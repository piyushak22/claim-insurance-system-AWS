using ClaimsApi.Models;
using MediatR;

namespace ClaimsApi.Events;

public record ClaimAdvancedEvent(Guid ClaimId, ClaimStage NewStage) : INotification;
