namespace ClaimsApi.Models;
public enum ClaimStage {
    InitialFiling = 1, DocumentCollection, PreliminaryReview, Investigation,
    MedicalReview, DamageAssessment, FraudCheck, ApprovalOrDenial,
    SettlementProcessing, CaseClosure
}
