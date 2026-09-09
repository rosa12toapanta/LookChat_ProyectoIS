using System.Net.Http.Headers;
using System.Text.Json;

namespace LookChat.Api.Services;

/// <summary>Accede a Supabase con el token del usuario; conserva sus permisos y nunca usa service_role.</summary>
public sealed class SupabaseGateway(HttpClient client, IConfiguration configuration)
{
    public async Task<JsonElement> Send(HttpMethod method, string path, string token, HttpContent? content, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(method, path) { Content = content };
        request.Headers.Add("apikey", configuration["Supabase:PublicKey"]);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(request, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            var code = "upstream_error";
            var message = "No se pudo completar la operación. Inténtalo de nuevo.";
            try
            {
                using var error = JsonDocument.Parse(body);
                if (error.RootElement.TryGetProperty("code", out var value)) code = value.GetString() ?? code;
                if (code == "P0001" && error.RootElement.TryGetProperty("message", out var detail)) message = detail.GetString() ?? message;
                if (code == "23505") message = "Este dato ya está registrado. Revisa el nombre de usuario.";
            }
            catch (JsonException) { }
            var status = (int)response.StatusCode;
            throw new ApiException(status >= 500 ? 502 : status, code, message);
        }
        using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "null" : body);
        return document.RootElement.Clone();
    }

    public Task<JsonElement> Rpc(string function, object? body, string token, CancellationToken ct) =>
        Send(HttpMethod.Post, $"rest/v1/rpc/{function}", token, JsonContent.Create(body ?? new { }), ct);
}

public sealed class ApiException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
}
