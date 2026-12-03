import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EXERCISES } from '../data/exercises';
import { MUSCLE_GROUPS } from '../data/muscles';
import {
  buildDurationTonnageChart,
  buildMonthCalendarGrid,
  buildMotivationInsight,
  computeMuscleHeatmap,
  computePeriodHomeStats,
  toLocalDateKey,
} from './homeStats';
import { HOME_SEED_WORKOUT_HISTORY } from './progression';

test('Month calendar starts on Monday and marks workout days in local timezone', () => {
  const now = new Date(2026, 11, 2, 14, 0, 0).getTime(); // Dec 2, 2026 (Wednesday)
  const nov30 = new Date(2026, 10, 30, 18, 0, 0).getTime();

  const cells = buildMonthCalendarGrid({
    year: 2026,
    monthIndex: 11, // December
    todayMs: now,
    history: [
      {
        id: 'w-nov30',
        title: 'Спина и бицепс',
        finishedAt: nov30,
        durationSec: 3600,
        qualityScore: 84,
        physiologicalLoad: 165,
        cnsOverloadPct: 76,
        totalTonnageKg: 4200,
        totalStaticKgSec: 0,
        completedSets: 14,
        exercisesSummary: [],
        setsSnapshot: [],
      },
    ],
  });

  // Dec 1, 2026 is Tuesday -> index 0 must be Monday Nov 30
  assert.equal(cells[0].dayNumber, 30);
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[0].workoutCount, 1);

  assert.equal(cells[1].dayNumber, 1);
  assert.equal(cells[1].inCurrentMonth, true);

  assert.equal(cells[2].dayNumber, 2);
  assert.equal(cells[2].isToday, true);
  assert.equal(cells.length % 7, 0);
});

test('Period stats & dual normalized chart aggregate seed history accurately', () => {
  const now = Date.now();
  const stats = computePeriodHomeStats({
    history: HOME_SEED_WORKOUT_HISTORY,
    days: 30,
    nowMs: now,
  });

  assert.ok(stats.workoutsCount >= 10);
  assert.ok(stats.exercisesCount >= 20);
  assert.ok(stats.setsCount >= 100);
  assert.ok(stats.repsCount >= 700);

  const chart = buildDurationTonnageChart({
    history: HOME_SEED_WORKOUT_HISTORY,
    days: 30,
    nowMs: now,
  });

  assert.equal(chart.length, stats.workoutsCount);
  assert.ok(chart.some((p) => p.durationPct === 100));
  assert.ok(chart.some((p) => p.tonnagePct === 100));
  for (const pt of chart) {
    assert.ok(pt.durationPct >= 8 && pt.durationPct <= 100);
    assert.ok(pt.tonnagePct >= 8 && pt.tonnagePct <= 100);
  }
});

test('5-day loaded muscle heatmap differentiates high, moderate, and idle zones', () => {
  const now = Date.now();
  const heatmap = computeMuscleHeatmap({
    history: HOME_SEED_WORKOUT_HISTORY,
    exercises: SEED_EXERCISES,
    muscles: MUSCLE_GROUPS,
    windowDays: 5,
    nowMs: now,
  });

  assert.equal(heatmap.quads.level, 2);
  assert.ok(heatmap.lats.level >= 1);
  assert.ok(heatmap.glutes.level >= 1);

  const novKey = toLocalDateKey(now);
  assert.match(novKey, /^\d{4}-\d{2}-\d{2}$/);

  const insight = buildMotivationInsight({
    history: HOME_SEED_WORKOUT_HISTORY,
    readinessScore: 80,
    cnsOverloadPct: 72,
    nowMs: now,
  });
  assert.ok(insight.workoutsLast14Days > 0);
});
