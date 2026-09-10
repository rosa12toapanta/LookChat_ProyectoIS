using System.Net.Http.Headers;
using System.Text.Json;
using System.Threading.RateLimiting;
using LookChat.Api.Services;

var builder = WebApplication.CreateBuilder(args);
// En desarrollo reutiliza solamente la URL y clave pública existentes, sin imprimirlas ni copiarlas al repositorio.
if (builder.Environment.IsDevelopment())
{
    var env = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "../../frontend/.env"));
    if (File.Exists(env)) foreach (var line in File.ReadLines(env))
    {
        var parts = line.Split('=', 2);
        if (parts.Length != 2) continue;
        var key = parts[0].Trim() switch { "VITE_SUPABASE_URL" => "Supabase:Url", "VITE_SUPABASE_ANON_KEY" => "Supabase:PublicKey", _ => null };
        if (key is not null && string.IsNullOrWhiteSpace(builder.Configuration[key])) builder.Configuration[key] = parts[1].Trim().Trim('"', '\'');
    }
}
if (!Uri.TryCreate(builder.Configuration["Supabase:Url"], UriKind.Absolute, out var supabaseUrl) || supabaseUrl.Scheme != "https" || string.IsNullOrWhiteSpace(builder.Configuration["Supabase:PublicKey"]))
    throw new InvalidOperationException("Configura Supabase:Url (HTTPS) y Supabase:PublicKey.");
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 2_097_152);
builder.Services.AddHttpClient<SupabaseGateway>(client => { client.BaseAddress = new Uri(supabaseUrl.AbsoluteUri.TrimEnd('/') + "/"); client.Timeout = TimeSpan.FromSeconds(30); })
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<SocialService>();
builder.Services.AddSingleton<ActivitySignal>();
builder.Services.AddScoped<MediaService>();
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy.WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? []).WithMethods("GET", "POST").WithHeaders("Authorization", "Content-Type")));
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = 429;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context => RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions { PermitLimit = 180, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});
var app = builder.Build();
// Errores uniformes; los detalles internos, tokens y respuestas privadas no se registran ni devuelven.
app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    try { await next(); }
    catch (Exception error) when (error is ApiException or HttpRequestException or TaskCanceledException or JsonException or BadHttpRequestException)
    {
        if (context.RequestAborted.IsCancellationRequested) return;
        var api = error as ApiException;
        context.Response.StatusCode = api?.Status ?? (error is JsonException or BadHttpRequestException ? 400 : 502);
        await context.Response.WriteAsJsonAsync(new { code = api?.Code ?? "request_failed", message = api?.Message ?? "No se pudo completar la solicitud. Revisa los datos o inténtalo de nuevo." });
    }
});
app.UseCors();
app.UseRateLimiter();
app.MapGet("/api/health", () => Results.Ok(new { status = "ok", service = "LookChat.Api", release = "chat-media-v1" }));
var api = app.MapGroup("/api");
// Auth verifica el token contra el proyecto configurado; nunca se confía en un JWT simplemente decodificado.
api.AddEndpointFilter(async (context, next) =>
{
    var http = context.HttpContext;
    if (!AuthenticationHeaderValue.TryParse(http.Request.Headers.Authorization, out var header) || header.Scheme != "Bearer" || string.IsNullOrWhiteSpace(header.Parameter))
        throw new ApiException(401, "unauthorized", "Inicia sesión para continuar.");
    var gateway = http.RequestServices.GetRequiredService<SupabaseGateway>();
    var user = await gateway.Send(HttpMethod.Get, "auth/v1/user", header.Parameter, null, http.RequestAborted);
    if (!user.TryGetProperty("id", out var id) || !Guid.TryParse(id.GetString(), out _)) throw new ApiException(401, "unauthorized", "La sesión no es válida.");
    http.Items["token"] = header.Parameter;
    http.Items["userId"] = id.GetString();
    return await next(context);
});
api.MapGet("/social", async (HttpContext http, SocialService social) => Results.Json(await social.Load(Token(http), http.RequestAborted)));
api.MapGet("/ready", async (HttpContext http, SocialService social) =>
{
    await social.Load(Token(http), http.RequestAborted);
    return Results.Ok(new { status = "ok", database = "connected", identity = "verified" });
});
api.MapGet("/events", async (HttpContext http, ActivitySignal signal) =>
{
    http.Response.ContentType = "text/event-stream";
    http.Response.Headers["X-Accel-Buffering"] = "no";
    var version = signal.Version;
    // La conexión se renueva para volver a verificar la sesión periódicamente.
    using var lifetime = CancellationTokenSource.CreateLinkedTokenSource(http.RequestAborted);
    lifetime.CancelAfter(TimeSpan.FromMinutes(2));
    try
    {
        while (!lifetime.IsCancellationRequested)
        {
            var latest = signal.Version;
            await http.Response.WriteAsync(latest != version ? "data: changed\n\n" : ": heartbeat\n\n", lifetime.Token);
            await http.Response.Body.FlushAsync(lifetime.Token);
            version = latest;
            await Task.Delay(1000, lifetime.Token);
        }
    }
    catch (OperationCanceledException) { }
});
api.MapPost("/social/operations", async (JsonElement body, HttpContext http, SocialService social, ActivitySignal signal) =>
{
    await social.Execute(body, (string)http.Items["userId"]!, Token(http), http.RequestAborted);
    signal.Changed();
    return Results.NoContent();
});
api.MapPost("/media", async (HttpContext http, MediaService media) =>
{
    var purpose = http.Request.Query["purpose"].FirstOrDefault() ?? "post";
    var path = await media.Upload(http.Request.Body, http.Request.ContentType?.Split(';')[0] ?? "", purpose,
        (string)http.Items["userId"]!, Token(http), http.RequestAborted);
    return Results.Ok(new { path });
});
api.MapPost("/media/sign", async (SignRequest body, HttpContext http, MediaService media) =>
    Results.Ok(new { signedUrl = await media.Sign(body.Path, Token(http), http.RequestAborted) }));
app.Run();
static string Token(HttpContext context) => (string)context.Items["token"]!;
public record SignRequest(string Path);
