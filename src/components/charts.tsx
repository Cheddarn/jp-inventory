"use client";
import { lang, localeOf, t } from "@/lib/i18n";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/client";
import type { Report } from "@/lib/types";

const IN = "#2a8a5c", OUT = "#b8903b", GRID = "#e1e9e3", INK = "#52655a";
const tick = { fill: INK, fontSize: 13 };
const day = (d: string) => new Intl.DateTimeFormat(localeOf(lang()), { day: "numeric", month: "short" }).format(new Date(`${d}T12:00:00`));
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const tip = { contentStyle: { borderRadius: 10, border: t("1px solid #dbe4dd"), fontSize: 14 }, cursor: { fill: "#e9efea" }, isAnimationActive: false } as const;

export function MovementChart({ data }: { data: { day: string; in: number; out: number }[] }) {
  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {[[t("Added"), IN], [t("Used or removed"), OUT]].map(([l, c]) => <span key={l} className="flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: c }} />{l}</span>)}
      </figcaption>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, left: -24, bottom: 0 }} barGap={2} barCategoryGap="28%" accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="day" tickFormatter={day} tick={tick} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
            <Tooltip {...tip} labelFormatter={(l) => day(String(l))} />
            <Bar dataKey="in" name="Added" fill={IN} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
            <Bar dataKey="out" name="Used or removed" fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function ReportChart({ chart }: { chart: NonNullable<Report["chart"]> }) {
  const byDay = chart.data.every((d) => isDay(d.name));
  const label = (s: string) => (byDay ? day(s) : s.length > 20 ? `${s.slice(0, 19)}…` : s);
  if (byDay) {
    return (
      <div className="h-56"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={chart.data} margin={{ top: 8, right: 0, left: -24, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tickFormatter={label} tick={tick} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
          <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
          <Tooltip {...tip} labelFormatter={(l) => day(String(l))} />
          <Bar dataKey="value" name={chart.unit} fill={IN} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer></div>
    );
  }
  return (
    <div style={{ height: chart.data.length * 38 + 12 }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={chart.data} layout="vertical" margin={{ top: 0, right: 44, left: 0, bottom: 0 }} accessibilityLayer>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey="name" width={138} tick={{ ...tick, fill: "#13251c" }} tickFormatter={label} tickLine={false} axisLine={false} interval={0} />
        <Tooltip {...tip} />
        <Bar dataKey="value" name={chart.unit} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
          {chart.data.map((d) => <Cell key={d.name} fill={IN} />)}
          <LabelList dataKey="value" position="right" fill="#13251c" fontSize={13} formatter={(v) => formatNumber(Number(v))} />
        </Bar>
      </BarChart>
    </ResponsiveContainer></div>
  );
}
