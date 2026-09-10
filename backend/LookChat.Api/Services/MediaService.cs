using System.Net.Http.Headers;
using System.Text;
using System.Text.RegularExpressions;

namespace LookChat.Api.Services;

/// <summary>Valida tamaño, firma y propiedad de los archivos y los guarda en Storage privado.</summary>
public sealed class MediaService(SupabaseGateway gateway,SocialService social,IConfiguration configuration)
{
    public const int MaximumBytes=2_097_152;
    public async Task<string> Upload(Stream stream,string mime,string purpose,string actor,string token,CancellationToken ct)
    {
        if(purpose is not ("post" or "avatar" or "message")) throw new ApiException(400,"invalid_media","Uso del archivo inválido.");
        await social.Load(token,ct);
        var limit=purpose=="avatar" ? 524288 : MaximumBytes;
        using var memory=new MemoryStream();var buffer=new byte[81920];int read;
        while((read=await stream.ReadAsync(buffer,ct))>0)
        {
            if(memory.Length+read>limit) throw new ApiException(413,"file_too_large",purpose=="avatar" ? "La foto admite hasta 500 KB." : "El archivo admite hasta 2 MB.");
            memory.Write(buffer,0,read);
        }
        var bytes=memory.ToArray();var extension=ValidateBytes(bytes,mime,purpose);
        var path=$"{actor}/{Guid.NewGuid()}.{extension}";
        var content=new ByteArrayContent(bytes);content.Headers.ContentType=new MediaTypeHeaderValue(mime);
        await gateway.Send(HttpMethod.Post,$"storage/v1/object/lookchat-media/{path}",token,content,ct);
        return path;
    }
    public async Task<string> Sign(string path,string token,CancellationToken ct)
    {
        var result=await gateway.Send(HttpMethod.Post,$"storage/v1/object/sign/lookchat-media/{EncodePath(path)}",token,JsonContent.Create(new{expiresIn=300}),ct);
        var url=result.GetProperty("signedURL").GetString();
        if(url is null || !url.StartsWith("/object/sign/",StringComparison.Ordinal)) throw new ApiException(502,"invalid_response","No se pudo preparar el enlace del archivo.");
        return configuration["Supabase:Url"]!.TrimEnd('/')+"/storage/v1"+url;
    }
    public static string EncodePath(string? path)
    {
        if(path is null || !Regex.IsMatch(path,@"^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|png|webp|gif|mp4|webm|m4a|ogg)$") || !Guid.TryParse(path.Split('/')[0],out _)) throw new ApiException(400,"invalid_path","Ruta de archivo inválida.");
        return string.Join('/',path.Split('/').Select(Uri.EscapeDataString));
    }
    public static void RequireOwnedPath(string path,string actor)
    {
        EncodePath(path);
        if(!path.StartsWith(actor+"/",StringComparison.OrdinalIgnoreCase)) throw new ApiException(403,"forbidden","El archivo no pertenece a esta cuenta.");
    }
    public static string ValidateBytes(byte[] bytes,string mime,string purpose)
    {
        if(bytes.Length==0 || bytes.Length>(purpose=="avatar" ? 524288 : MaximumBytes)) throw new ApiException(413,"invalid_media","Tamaño de archivo inválido.");
        bool Starts(params byte[] signature)=>bytes.AsSpan().StartsWith(signature);
        string At(int offset,int count)=>bytes.Length>=offset+count ? Encoding.ASCII.GetString(bytes,offset,count) : "";
        var extension=mime switch
        {
            "image/jpeg" when Starts(0xff,0xd8,0xff)=>"jpg",
            "image/png" when Starts(137,80,78,71,13,10,26,10)=>"png",
            "image/gif" when At(0,6) is "GIF87a" or "GIF89a"=>"gif",
            "image/webp" when At(0,4)=="RIFF" && At(8,4)=="WEBP"=>"webp",
            "video/mp4" when purpose!="avatar" && At(4,4)=="ftyp"=>"mp4",
            "video/webm" when purpose!="avatar" && Starts(0x1a,0x45,0xdf,0xa3)=>"webm",
            "audio/webm" when purpose=="message" && Starts(0x1a,0x45,0xdf,0xa3)=>"webm",
            "audio/mp4" when purpose=="message" && At(4,4)=="ftyp"=>"m4a",
            "audio/ogg" when purpose=="message" && At(0,4)=="OggS"=>"ogg",
            _=>null
        };
        return extension ?? throw new ApiException(400,"invalid_media","El contenido no coincide con una imagen o video permitido.");
    }
}
