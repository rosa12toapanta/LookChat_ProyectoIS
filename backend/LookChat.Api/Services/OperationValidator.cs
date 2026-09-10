using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace LookChat.Api.Services;

/// <summary>Valida contratos, tamaños e identificadores antes de ejecutar una transacción social.</summary>
public static class OperationValidator
{
    private static readonly HashSet<string> Kinds = ["profile", "privacy", "block", "unblock", "follow", "unfollow", "request", "cancel_request", "accept", "reject", "post", "delete_post", "like", "unlike", "save", "unsave", "comment", "delete_comment", "report", "message", "read", "suspend", "dismiss_report"];
    public static void Validate(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object || !body.TryGetProperty("operations", out var ops) || ops.ValueKind != JsonValueKind.Array || ops.GetArrayLength() is < 1 or > 100) Fail("Envía entre 1 y 100 operaciones.");
        foreach (var op in body.GetProperty("operations").EnumerateArray())
        {
            if (op.ValueKind != JsonValueKind.Object) Fail("Operación inválida.");
            var kind = Text(op,"kind",30,true);
            if (!Kinds.Contains(kind) && kind is not ("message_react" or "message_pin" or "message_unsend" or "comment_like" or "comment_unlike")) Fail("Operación desconocida.");
            if(kind is "comment_like" or "comment_unlike") { PositiveId(op,"postId"); PositiveId(op,"id"); }
            if(kind=="comment" && op.TryGetProperty("parentId",out var parent) && parent.ValueKind!=JsonValueKind.Null) PositiveId(op,"parentId");
            if (kind is "message_react" or "message_pin" or "message_unsend") PositiveId(op,"id");
            if (kind=="message_react" && Text(op,"emoji",16) is not ("" or "❤️" or "😂" or "😮" or "😢" or "👏" or "🔥")) Fail("Reacción inválida.");
            if (kind=="message_pin" && (!op.TryGetProperty("value",out var pin) || pin.ValueKind is not (JsonValueKind.True or JsonValueKind.False))) Fail("Valor inválido.");
            foreach (var property in op.EnumerateObject())
                if (property.Value.ValueKind == JsonValueKind.String && property.Value.GetString()!.Length > 4096) Fail("Un campo supera el tamaño permitido.");
            if (kind is "block" or "unblock" or "follow" or "unfollow" or "request" or "cancel_request" or "accept" or "reject" or "message" or "suspend")
                if (!Guid.TryParse(Text(op,"target",36,true),out _)) Fail("El destinatario no es válido.");
            if (kind is "delete_post" or "like" or "unlike" or "save" or "unsave" or "comment" or "delete_comment" or "report") PositiveId(op,"postId");
            if (kind is "read" or "delete_comment" or "dismiss_report") PositiveId(op,"id");
            if (kind is "privacy" or "suspend")
                if (!op.TryGetProperty("value",out var flag) || flag.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) Fail("El valor debe ser verdadero o falso.");
            if (kind == "profile")
            {
                Text(op,"name",80,true);
                if (!Regex.IsMatch(Text(op,"username",30,true),"^[a-z0-9._]{3,30}$")) Fail("El usuario debe tener de 3 a 30 letras minúsculas, números, puntos o guiones bajos.");
                Text(op,"bio",150); Text(op,"avatar",200);
                // Las cuentas antiguas pueden no tener fecha; si se proporciona se valida estrictamente.
                var birthday=Text(op,"birth",10);
                if(birthday.Length>0)
                {
                    if (!DateOnly.TryParseExact(birthday,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var birth)) Fail("Fecha de nacimiento inválida.");
                    var today=DateOnly.FromDateTime(DateTime.UtcNow);
                    if (birth>today.AddYears(-13) || birth<today.AddYears(-120)) Fail("La edad permitida es de 13 a 120 años.");
                }
            }
            if (kind == "post")
            {
                var type=Text(op,"type",10,true);var media=Text(op,"media",200);var text=Text(op,"text",2200);
                if (type is not ("image" or "video" or "text")) Fail("Tipo de publicación inválido.");
                if (type=="text" ? media.Length!=0 || text.Trim().Length==0 : media.Length==0) Fail("Añade contenido válido a la publicación.");
                Text(op,"location",80);Text(op,"alt",250);
            }
            if(kind=="comment") Text(op,"text",500,true);
            if(kind=="report") Text(op,"reason",500,true);
            if(kind=="message")
            {
                if(op.TryGetProperty("replyTo",out var reply) && reply.ValueKind!=JsonValueKind.Null) PositiveId(op,"replyTo");
                Text(op,"text",2000,true);
                if(op.TryGetProperty("forwardId",out var forward) && forward.ValueKind!=JsonValueKind.Null) PositiveId(op,"forwardId");
                var mediaType=Text(op,"mediaType",10); var media=Text(op,"media",200);
                if(mediaType is not ("" or "text" or "image" or "video" or "audio" or "sticker")) Fail("Tipo de mensaje inválido.");
                if(mediaType is "" or "text") { if(media.Length>0) Fail("El mensaje de texto no admite archivo."); }
                else if(media.Length==0 && (!op.TryGetProperty("forwardId",out var source) || source.ValueKind==JsonValueKind.Null)) Fail("Falta el archivo del mensaje.");
                if(mediaType=="sticker" && (media.Length>32 || media.Any(char.IsLetterOrDigit))) Fail("Sticker inválido.");
                if(op.TryGetProperty("postId",out var post) && post.ValueKind!=JsonValueKind.Null) PositiveId(op,"postId");
            }
        }
    }
    public static string Text(JsonElement op,string key,int limit,bool required=false)
    {
        if(!op.TryGetProperty(key,out var value) || value.ValueKind==JsonValueKind.Null)
        { if(required) Fail($"Falta el campo {key}.");return ""; }
        if(value.ValueKind!=JsonValueKind.String) Fail($"El campo {key} debe ser texto.");
        var text=value.GetString()!;
        if(text.Length>limit || required && string.IsNullOrWhiteSpace(text)) Fail($"Revisa el campo {key} (máximo {limit} caracteres).");
        return text;
    }
    private static void PositiveId(JsonElement op,string key)
    { if(!long.TryParse(Text(op,key,20,true),NumberStyles.None,CultureInfo.InvariantCulture,out var id) || id<=0) Fail($"Identificador {key} inválido."); }
    private static void Fail(string message)=>throw new ApiException(400,"validation_error",message);
}
