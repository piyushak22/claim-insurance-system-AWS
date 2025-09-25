namespace YourNamespace.Dtos;

public record AnalyticsSummaryDto(int TotalClaims, int OpenClaims, double AvgCycleTimeDays, int FraudFlagged);
public record SeriesPoint(DateTime Date, int Count);
public record StageBreakdownItem(string Stage, int Count);
public record CycleTimeStats(double MeanDays, double MedianDays, double P95Days, int SampleSize);
