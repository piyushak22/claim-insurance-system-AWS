using System.ComponentModel.DataAnnotations;

namespace ClaimsApi.Dtos;

public class CreateClaimDto {
    [Required] public string PolicyHolder { get; set; } = string.Empty;
    [Required] public string PolicyNumber { get; set; } = string.Empty;
}
