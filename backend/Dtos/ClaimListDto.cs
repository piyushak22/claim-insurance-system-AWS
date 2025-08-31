using ClaimsApi.Models;

namespace ClaimsApi.Dtos;
public class ClaimListDto
{
    public Guid Id { get; set; }
    public string PolicyHolder { get; set; } = string.Empty;
    public string PolicyNumber { get; set; } = string.Empty;
    public ClaimStage Stage { get; set; }
    public DateTime LastUpdatedUtc { get; set; }
    public int DocumentCount { get; set; }
}
