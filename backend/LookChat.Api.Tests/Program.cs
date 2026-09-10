using System.Net;
using System.Text.Json;
using LookChat.Api.Services;
using Microsoft.Extensions.Configuration;

// Pruebas sin servicios externos: fallan con código de salida distinto de cero ante una regresión.
static JsonElement Json(string value) => JsonDocument.Parse(value).RootElement;
static void Assert(bool condition, string message) { if (!condition) throw new Exception(message); }
foreach (var invalid in new[] { "{}", "{\"operations\":[]}", "{\"operations\":[{\"kind\":\"grant_admin\"}]}" })
{
    try { OperationValidator.Validate(Json(invalid)); throw new Exception("Se aceptó una operación inválida"); }
    catch (ApiException e) { Assert(e.Status == 400, "Estado de validación incorrecto"); }
}
OperationValidator.Validate(Json("{\"operations\":[{\"kind\":\"like\",\"postId\":\"1\"}]}"));
var handler = new FakeHandler();
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["Supabase:PublicKey"]="public-test" }).Build();
var gateway = new SupabaseGateway(new HttpClient(handler) { BaseAddress = new Uri("https://project.example/") },config);
await gateway.Rpc("lc_mutate", new { operations = new[] { new { kind="like",postId="1" } } },"user-token",default);
Assert(handler.Authorization == "Bearer user-token", "No se conservó la identidad del usuario");
Assert(handler.Path == "/rest/v1/rpc/lc_mutate", "Ruta incorrecta");
handler.Status=HttpStatusCode.Forbidden;
handler.Body="{\"message\":\"internal database secret\"}";
try { await gateway.Rpc("lc_snapshot",null,"user-token",default); throw new Exception("Se ocultó un error de permisos"); }
catch(ApiException e) { Assert(e.Status==403 && !e.Message.Contains("secret"),"Se filtró un detalle interno"); }
handler.Status=HttpStatusCode.BadRequest;
handler.Body="{\"code\":\"P0001\",\"message\":\"Publicación no disponible.\"}";
try { await gateway.Rpc("lc_mutate",new {},"user-token",default); throw new Exception("Error no propagado"); }
catch(ApiException e) { Assert(e.Message=="Publicación no disponible.","Mensaje de dominio perdido"); }
var actor="11111111-1111-4111-8111-111111111111";
var other="22222222-2222-4222-8222-222222222222";
var snapshot=Json(JsonSerializer.Serialize(new {
    users=new[]{new{id=actor,role="user",username="santiago",suspended=false,blocked=Array.Empty<string>()},new{id=other,role="user",username="otro",suspended=false,blocked=Array.Empty<string>()}},
    posts=new[]{new{id="1",userId=other,comments=Array.Empty<object>()}},
    notifications=Array.Empty<object>(),requests=Array.Empty<object>()
}));
var like=Json("{\"operations\":[{\"kind\":\"like\",\"postId\":\"1\"}]}");
SocialService.ValidatePermissions(like,snapshot,actor);
foreach(var command in new[]{new{kind="delete_post",postId=(string?)"1",target=(string?)null},new{kind="suspend",postId=(string?)null,target=(string?)other}})
{
    var body=Json(JsonSerializer.Serialize(new{operations=new[]{command}},new JsonSerializerOptions{DefaultIgnoreCondition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull}));
    try { SocialService.ValidatePermissions(body,snapshot,actor); throw new Exception("Permiso indebido aceptado"); }
    catch(ApiException e){Assert(e.Status==403,"Debe rechazar permisos ajenos");}
}
Assert(MediaService.ValidateBytes([137,80,78,71,13,10,26,10],"image/png","avatar")=="png","Firma PNG rechazada");
Assert(MediaService.ValidateBytes([0x1a,0x45,0xdf,0xa3],"audio/webm","message")=="webm","Audio WebM rechazado");
Assert(MediaService.ValidateBytes([79,103,103,83],"audio/ogg","message")=="ogg","Audio Ogg rechazado");
Assert(MediaService.ValidateBytes([0,0,0,12,102,116,121,112],"audio/mp4","message")=="m4a","Audio MP4 rechazado");
OperationValidator.Validate(Json(JsonSerializer.Serialize(new{operations=new[]{new{kind="message",target=other,text="Sticker",mediaType="sticker",media="🥰"}}})));
foreach(var action in new Action[]{
    ()=>MediaService.ValidateBytes([0x1a,0x45,0xdf,0xa3],"audio/webm","post"),
    ()=>OperationValidator.Validate(Json(JsonSerializer.Serialize(new{operations=new[]{new{kind="message",target=other,text="Archivo",mediaType="image",media=""}}}))),
    ()=>MediaService.ValidateBytes([1,2,3],"image/png","post"),
    ()=>MediaService.ValidateBytes([0x1a,0x45,0xdf,0xa3],"video/webm","avatar"),
    ()=>MediaService.RequireOwnedPath($"{other}/{Guid.NewGuid()}.png",actor),
    ()=>MediaService.EncodePath("../archivo.png")})
{
    try{action();throw new Exception("Archivo inválido aceptado");}catch(ApiException){}
}
handler.Status=HttpStatusCode.OK;
handler.Body=snapshot.GetRawText();
var social=new SocialService(gateway);
await social.Execute(like,actor,"user-token",default);
Assert(handler.Path=="/rest/v1/rpc/lc_mutate","No se confirmó la transacción validada");
var media=new MediaService(gateway,social,config);
var uploaded=await media.Upload(new MemoryStream([137,80,78,71,13,10,26,10]),"image/png","avatar",actor,"user-token",default);
Assert(uploaded.StartsWith(actor+"/") && handler.Path=="/storage/v1/object/lookchat-media/"+uploaded,"No se guardó el archivo bajo su propietario");
Console.WriteLine("OK: contratos, permisos, transacción, subida privada, firmas de archivos, identidad y errores seguros.");
sealed class FakeHandler : HttpMessageHandler
{
    public string? Authorization,Path;
    public HttpStatusCode Status=HttpStatusCode.OK;
    public string Body="null";
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
    {
        Authorization=request.Headers.Authorization?.ToString();Path=request.RequestUri?.AbsolutePath;
        return Task.FromResult(new HttpResponseMessage(Status) { Content=new StringContent(Body) });
    }
}

