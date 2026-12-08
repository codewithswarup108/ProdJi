import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type OutputPoint = { day: string; planned: number; actual: number }

export default function OutputChart({ data }: { data: OutputPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        accessibilityLayer
        data={data}
        barGap={6}
        margin={{ top: 6, right: 4, left: -22, bottom: 0 }}
      >
        <CartesianGrid stroke="#e9eeeb" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="day" tick={{ fill: '#66786f', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#66786f', fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ border: '1px solid #e5ebe7', borderRadius: 8, fontSize: 12 }} />
        <Bar dataKey="planned" name="Planned" fill="#e3eae6" radius={[3, 3, 0, 0]} maxBarSize={18} />
        <Bar dataKey="actual" name="Built" fill="#308a6e" radius={[3, 3, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}
