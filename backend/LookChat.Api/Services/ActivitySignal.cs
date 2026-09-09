namespace LookChat.Api.Services;

/// <summary>Avisa de transacciones confirmadas; no transmite datos privados ni identidades.</summary>
public sealed class ActivitySignal
{
    private long version;
    public long Version => Interlocked.Read(ref version);
    public void Changed() => Interlocked.Increment(ref version);
}
