using System;
using ClaimsApi.Models;

namespace ClaimsApi.Dtos
{
    public class StageEventDto
    {
        public DateTime AtUtc { get; set; }
        public ClaimStage From { get; set; }
        public ClaimStage To { get; set; }
        public string Note { get; set; } = string.Empty;
    }
}
