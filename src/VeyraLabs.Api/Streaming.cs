namespace VeyraLabs.Api;

public static class Streaming
{
    // Sends a model's words as they arrive.
    public static async Task StreamText(HttpContext context, IAsyncEnumerable<string> words)
    {
        var cancel = context.RequestAborted;
        await using var reply = words.GetAsyncEnumerator(cancel);
        // Wait for the first words before answering, so failures still arrive as ordinary errors.
        var more = await reply.MoveNextAsync();
        context.Response.ContentType = "text/plain; charset=utf-8";
        try
        {
            while (more)
            {
                await context.Response.WriteAsync(reply.Current, cancel);
                await context.Response.Body.FlushAsync(cancel);
                more = await reply.MoveNextAsync();
            }
        }
        catch (Exception e) when (e is LabException or IOException or HttpRequestException or OperationCanceledException)
        {
            context.Abort(); // the browser sees a broken stream, not a silently shortened answer
        }
    }
}
