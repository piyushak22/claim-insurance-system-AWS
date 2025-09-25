// backend/Controllers/DevController.cs
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ClaimsApi.Data;
using ClaimsApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Controllers
{
    [ApiController]
    [Route("api/dev")]
    public class DevController : ControllerBase
    {
        private readonly ClaimsDbContext _db;
        public DevController(ClaimsDbContext db) => _db = db;

        // POST /api/dev/seed?count=200&reset=false
        [HttpPost("seed")]
        public async Task<IActionResult> Seed([FromQuery] int count = 200, [FromQuery] bool reset = false)
        {
            if (count < 1) count = 1;
            if (count > 5000) count = 5000; // safety cap

            if (reset)
            {
                await _db.Database.EnsureDeletedAsync();
                await _db.Database.MigrateAsync();
            }
            else
            {
                await _db.Database.MigrateAsync();
            }

            var now = DateTime.UtcNow;
            var rand = new Random(42);

            string[] first = { "Ava","Ben","Cam","Devi","Eli","Farah","Gus","Hana","Ivan","Jae","Kira","Leo","Mina","Nate","Omar","Priya","Quinn","Riya","Sam","Tara","Uma","Vik","Wes","Xiu","Yara","Zane" };
            string[] last  = { "Patel","Smith","Johnson","Li","Khan","Brown","Garcia","Kim","Singh","Davis","Miller","Wilson","Lopez","Martinez","Anderson" };
            string[] prefixes = { "AV","BW","CX","DL","EM","FN","GP","HQ","IR","JS","KT","LM","NP","OQ","PR","QS","RT","SU","TV","UW","VX","WY","XZ" };

            // Weighted choice helper
            ClaimStage PickOpenStage()
            {
                // Heavier on early/middle stages
                var bucket = rand.NextDouble();
                if (bucket < 0.15) return ClaimStage.InitialFiling;
                if (bucket < 0.30) return ClaimStage.DocumentCollection;
                if (bucket < 0.45) return ClaimStage.PreliminaryReview;
                if (bucket < 0.57) return ClaimStage.Investigation;
                if (bucket < 0.69) return ClaimStage.MedicalReview;
                if (bucket < 0.81) return ClaimStage.DamageAssessment;
                if (bucket < 0.91) return ClaimStage.FraudCheck;
                return ClaimStage.ApprovalOrDenial;
            }

            var list = new List<Claim>(count);
            int serial = 10000;

            for (int i = 0; i < count; i++)
            {
                var holder = $"{first[rand.Next(first.Length)]} {last[rand.Next(last.Length)]}";
                var policy = $"{prefixes[rand.Next(prefixes.Length)]}-{serial++}";

                // Spread CreatedAt across last 120 days with random hours/minutes
                var created = now.Date.AddDays(-rand.Next(0, 120))
                                      .AddHours(rand.Next(0, 24))
                                      .AddMinutes(rand.Next(0, 60));

                bool willClose = rand.NextDouble() < 0.45; // ~45% closed
                DateTime? closed = null;
                ClaimStage stage;

                if (willClose)
                {
                    // Closed sometime after created
                    var days = rand.Next(1, 45);
                    closed = created.AddDays(days);
                    stage = (rand.NextDouble() < 0.70)
                        ? ClaimStage.CaseClosure
                        : ClaimStage.SettlementProcessing;
                }
                else
                {
                    stage = PickOpenStage();
                }

                list.Add(new Claim
                {
                    PolicyHolder = holder,
                    PolicyNumber = policy,
                    Stage = stage,
                    CreatedAt = created,
                    ClosedAt = closed
                });
            }

            await _db.Claims.AddRangeAsync(list);
            await _db.SaveChangesAsync();

            // return a quick summary
            var byStage = await _db.Claims
                .GroupBy(c => c.Stage)
                .Select(g => new { stage = g.Key.ToString(), count = g.Count() })
                .OrderByDescending(x => x.count)
                .ToListAsync();

            var closedCount = await _db.Claims.CountAsync(c => c.ClosedAt != null);

            return Ok(new
            {
                total = await _db.Claims.CountAsync(),
                closed = closedCount,
                stages = byStage
            });
        }
    }
}
