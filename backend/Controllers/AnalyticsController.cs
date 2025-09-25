// backend/Controllers/AnalyticsController.cs
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ClaimsApi.Data;    // DbContext
using ClaimsApi.Models;  // Claim + ClaimStage
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AnalyticsController : ControllerBase
    {
        private readonly ClaimsDbContext _db;
        public AnalyticsController(ClaimsDbContext db) { _db = db; }

        // GET /api/analytics/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
        [HttpGet("summary")]
        public async Task<IActionResult> Summary([FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
        {
            var start = from?.Date;
            var endEx = to?.Date.AddDays(1); // inclusive "to"
            var cutoff = new DateTime(2000, 1, 1); // ignore bogus defaults

            var q = _db.Claims.AsQueryable();
            if (start.HasValue) q = q.Where(c => c.CreatedAt >= start.Value);
            if (endEx.HasValue) q = q.Where(c => c.CreatedAt < endEx.Value);

            var list = await q.ToListAsync();

            int total = list.Count;
            int open = list.Count(c =>
                c.Stage != ClaimStage.SettlementProcessing &&
                c.Stage != ClaimStage.CaseClosure);
            int fraud = list.Count(c => c.Stage == ClaimStage.FraudCheck);

            // avg cycle time over rows that have both CreatedAt and ClosedAt
            var cycles = list
                .Where(c => c.ClosedAt != null && c.CreatedAt > cutoff && c.ClosedAt >= c.CreatedAt)
                .Select(c => (c.ClosedAt!.Value - c.CreatedAt).TotalDays)
                .ToList();

            double avgCycle = cycles.Count > 0 ? Math.Round(cycles.Average(), 1) : 0.0;

            return Ok(new
            {
                totalClaims = total,
                openClaims = open,
                avgCycleTimeDays = avgCycle,
                fraudFlagged = fraud
            });
        }


        // GET /api/analytics/stages
        [HttpGet("stages")]
        public async Task<IEnumerable<object>> StageBreakdown()
        {
            var list = await _db.Claims.ToListAsync();
            var groups = list
                .GroupBy(c => c.Stage.ToString())
                .OrderByDescending(g => g.Count());

            var result = new List<object>();
            foreach (var g in groups)
                result.Add(new { stage = g.Key, count = g.Count() });

            return result;
        }

        // GET /api/analytics/timeseries
        // (Returns empty array until you add CreatedAt to the Claim model)
        // GET /api/analytics/timeseries?bucket=day&from=YYYY-MM-DD&to=YYYY-MM-DD
        // GET /api/analytics/timeseries?bucket=day&from=YYYY-MM-DD&to=YYYY-MM-DD
        [HttpGet("timeseries")]
        public async Task<IEnumerable<object>> TimeSeries(
            [FromQuery] string bucket = "day",
            [FromQuery] DateTime? from = null,
            [FromQuery] DateTime? to = null)
        {
            var cutoff = new DateTime(2000, 1, 1); // ignore bogus default dates
            var q = _db.Claims.Where(c => c.CreatedAt > cutoff);

            // Normalize range: start = from.Date, end = (to.Date + 1 day) exclusive
            if (from.HasValue)
            {
                var start = from.Value.Date;
                q = q.Where(c => c.CreatedAt >= start);
            }
            if (to.HasValue)
            {
                var endExclusive = to.Value.Date.AddDays(1);
                q = q.Where(c => c.CreatedAt < endExclusive);
            }

            var days = await q.Select(c => c.CreatedAt.Date).ToListAsync();
            return days
                .GroupBy(d => d)
                .OrderBy(g => g.Key)
                .Select(g => new { date = g.Key, count = g.Count() })
                .ToList();
        }


        // GET /api/analytics/cycletime?from=YYYY-MM-DD&to=YYYY-MM-DD
        [HttpGet("cycletime")]
        public async Task<IActionResult> CycleTime([FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
        {
            var start = from?.Date;
            var endEx = to?.Date.AddDays(1); // inclusive "to"

            var q = _db.Claims.AsQueryable()
                .Where(c => c.ClosedAt != null);

            if (start.HasValue) q = q.Where(c => c.CreatedAt >= start.Value);
            if (endEx.HasValue) q = q.Where(c => c.CreatedAt < endEx.Value);

            var pairs = await q
                .Select(c => new { c.CreatedAt, c.ClosedAt })
                .ToListAsync();

            var vals = pairs
                .Where(x => x.ClosedAt.HasValue && x.ClosedAt.Value >= x.CreatedAt)
                .Select(x => (x.ClosedAt!.Value - x.CreatedAt).TotalDays)
                .OrderBy(d => d)
                .ToList();

            int n = vals.Count;
            if (n == 0)
                return Ok(new { meanDays = 0.0, medianDays = 0.0, p95Days = 0.0, sampleSize = 0 });

            double mean = Math.Round(vals.Average(), 1);
            double median = (n % 2 == 1) ? vals[n / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2.0;
            double p95 = vals[(int)Math.Ceiling(n * 0.95) - 1];

            return Ok(new
            {
                meanDays = Math.Round(mean, 1),
                medianDays = Math.Round(median, 1),
                p95Days = Math.Round(p95, 1),
                sampleSize = n
            });
        }

    }
}
