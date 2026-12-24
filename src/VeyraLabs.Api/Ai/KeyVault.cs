using System.Security.Cryptography;
using System.Text;

namespace VeyraLabs.Api.Ai;

/// <summary>
/// Keeps the AI server's key unreadable on disk. On Windows it is encrypted for the signed-in user, so a copy of the
/// database is no use to anyone else. Other systems have nothing like it built in, and the key is stored as written.
/// </summary>
public static class KeyVault
{
    private const string Mark = "dpapi:";

    public static string Seal(string key) => key.Length == 0 || !OperatingSystem.IsWindows()
        ? key
        : Mark + Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key), null, DataProtectionScope.CurrentUser));

    /// <summary>Empty when the key was sealed by another user or computer. A key saved by an older version is returned as is.</summary>
    public static string Open(string saved)
    {
        if (!saved.StartsWith(Mark, StringComparison.Ordinal)) return saved;
        if (!OperatingSystem.IsWindows()) return "";
        try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(saved[Mark.Length..]), null, DataProtectionScope.CurrentUser)); }
        catch (Exception e) when (e is CryptographicException or FormatException) { return ""; }
    }
}
