using System.Text.Json;

namespace LookChat.Api.Services;

/// <summary>Comprueba cuenta, propiedad y moderación en C#; PostgreSQL vuelve a validar al confirmar la transacción.</summary>
public sealed class SocialService(SupabaseGateway gateway)
{
    public async Task<JsonElement> Load(string token,CancellationToken ct)
    {
        var state=await gateway.Rpc("lc_snapshot",null,token,ct);
        if(state.ValueKind!=JsonValueKind.Object || !state.TryGetProperty("users",out _)) throw new ApiException(502,"invalid_response","Respuesta incompleta de la base de datos.");
        return state;
    }
    public async Task Execute(JsonElement body,string actor,string token,CancellationToken ct)
    {
        OperationValidator.Validate(body);
        var state=await Load(token,ct);
        ValidatePermissions(body,state,actor);
        // No se guardan referencias a archivos inexistentes o pertenecientes a otra cuenta.
        foreach(var op in body.GetProperty("operations").EnumerateArray())
        {
            var kind=op.GetProperty("kind").GetString();
            var path=kind=="profile" ? OperationValidator.Text(op,"avatar",200) : (kind=="post" || kind=="message" && OperationValidator.Text(op,"mediaType",10)!="sticker" && OperationValidator.Text(op,"forwardId",20)=="") ? OperationValidator.Text(op,"media",200) : "";
            if(path.Length>0) await gateway.Send(HttpMethod.Post,$"storage/v1/object/sign/lookchat-media/{MediaService.EncodePath(path)}",token,JsonContent.Create(new{expiresIn=1}),ct);
        }
        await gateway.Rpc("lc_mutate",body,token,ct);
    }
    public static void ValidatePermissions(JsonElement body,JsonElement state,string actor)
    {
        var users=state.GetProperty("users").EnumerateArray().ToDictionary(u=>u.GetProperty("id").GetString()!);
        if(!users.TryGetValue(actor,out var me) || Flag(me,"suspended")) Denied("Tu cuenta no está activa.");
        var admin=me.GetProperty("role").GetString()=="admin";
        var posts=state.GetProperty("posts").EnumerateArray().ToDictionary(p=>p.GetProperty("id").GetString()!);
        foreach(var op in body.GetProperty("operations").EnumerateArray())
        {
            var kind=op.GetProperty("kind").GetString();
            if(kind is "suspend" or "dismiss_report") if(!admin) Denied("Acción reservada para administración.");
            if(op.TryGetProperty("target",out var targetElement))
            {
                var targetId=targetElement.GetString()!;
                if(!users.TryGetValue(targetId,out var target)) Denied("No se encontró la cuenta.");
                if(targetId==actor) Denied("No puedes realizar esta acción sobre tu propia cuenta.");
                if(kind is not ("block" or "unblock" or "suspend") && (Flag(target,"suspended") || Contains(me,"blocked",targetId) || Contains(target,"blocked",actor))) Denied("No puedes interactuar con esta cuenta.");
                if(kind is "accept" or "reject")
                    if(!state.GetProperty("requests").EnumerateArray().Any(r=>r.GetProperty("from").GetString()==targetId && r.GetProperty("to").GetString()==actor)) Denied("La solicitud ya no está pendiente.");
            }
            if(op.TryGetProperty("postId",out var id) && id.ValueKind!=JsonValueKind.Null)
            {
                if(!posts.TryGetValue(id.GetString()!,out var post)) Denied("Publicación no disponible.");
                if(kind=="delete_post" && !admin && post.GetProperty("userId").GetString()!=actor) Denied("Solo puedes eliminar tus publicaciones.");
                if(kind=="delete_comment")
                {
                    var comments=post.GetProperty("comments").EnumerateArray().Where(c=>c.GetProperty("id").GetString()==op.GetProperty("id").GetString()).ToArray();
                    if(comments.Length!=1 || !admin && comments[0].GetProperty("userId").GetString()!=actor && post.GetProperty("userId").GetString()!=actor) Denied("No puedes eliminar este comentario.");
                }
            }
            if(kind=="read" && !state.GetProperty("notifications").EnumerateArray().Any(n=>n.GetProperty("id").GetString()==op.GetProperty("id").GetString() && n.GetProperty("to").GetString()==actor)) Denied("Notificación no disponible.");
            if(kind=="profile" && users.Any(u=>u.Key!=actor && string.Equals(u.Value.GetProperty("username").GetString(),op.GetProperty("username").GetString(),StringComparison.OrdinalIgnoreCase))) throw new ApiException(409,"duplicate_username","Este nombre de usuario ya está ocupado.");
            var media=kind=="profile" ? OperationValidator.Text(op,"avatar",200) : (kind=="post" || kind=="message" && OperationValidator.Text(op,"mediaType",10)!="sticker" && OperationValidator.Text(op,"forwardId",20)=="") ? OperationValidator.Text(op,"media",200) : "";
            if(media.Length>0) MediaService.RequireOwnedPath(media,actor);
        }
    }
    private static bool Flag(JsonElement value,string key)=>value.TryGetProperty(key,out var flag) && flag.ValueKind==JsonValueKind.True;
    private static bool Contains(JsonElement value,string key,string id)=>value.GetProperty(key).EnumerateArray().Any(x=>x.GetString()==id);
    private static void Denied(string message)=>throw new ApiException(403,"forbidden",message);
}
