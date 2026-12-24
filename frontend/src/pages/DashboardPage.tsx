import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router';
import { dashboardApi } from '@/api/services';
import { ErrorAlert, PageHeader, StatCard } from '@/components/ui/Misc';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/forms';
import {
  formatDate,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
} from '@/lib/format';

const RANGES = [
  { label: '7 วัน', days: 7 },
  { label: '30 วัน', days: 30 },
  { label: '90 วัน', days: 90 },
];
// backend รับช่วงเวลาเป็นวันที่ YYYY-MM-DD (เวลาไทย) — en-CA ให้รูปแบบนี้พอดี
const bangkokDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-box bg-base-100 p-5 shadow">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function DashboardPage() {
  const [days, setDays] = useState(30);
  // จับเวลา "ตอนนี้" ครั้งเดียวตอนเปิดหน้า (เรียก Date.now ทุก render จะทำให้ query key เปลี่ยนตลอด)
  const [now] = useState(() => Date.now());
  const range = { from: bangkokDate(now - days * 86_400_000), to: bangkokDate(now) };
  const key = [days, now];

  const summary = useQuery({
    queryKey: ['dash', 'summary', ...key],
    queryFn: () => dashboardApi.summary(range),
  });
  const trend = useQuery({
    queryKey: ['dash', 'trend', ...key],
    queryFn: () => dashboardApi.trend(range),
  });
  const techs = useQuery({
    queryKey: ['dash', 'techs', ...key],
    queryFn: () => dashboardApi.technicians(range),
  });
  const top = useQuery({
    queryKey: ['dash', 'top', ...key],
    queryFn: () => dashboardApi.topAssets(range),
  });

  if (summary.isPending) return <Spinner />;
  if (summary.isError) return <ErrorAlert message={errorMessage(summary.error)} />;
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="แดชบอร์ด"
        subtitle="ภาพรวมงานแจ้งซ่อม"
        actions={
          <div className="join">
            {RANGES.map((r) => (
              <button
                key={r.days}
                className={`btn btn-sm join-item ${days === r.days ? 'btn-primary' : ''}`}
                onClick={() => setDays(r.days)}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="งานในช่วงที่เลือก" value={s.totalTickets} />
        <StatCard
          title="เกินกำหนดขณะนี้"
          value={s.overdueNow}
          tone={s.overdueNow > 0 ? 'error' : 'success'}
          desc="เกิน SLA และยังไม่เสร็จ"
        />
        <StatCard
          title="ทัน SLA (การแก้ไข)"
          value={pct(s.slaCompliance.resolutionPercent)}
          desc={`${s.slaCompliance.resolutionSample} งาน · ตอบรับ ${pct(s.slaCompliance.responsePercent)}`}
          tone="success"
        />
        <StatCard
          title="เวลาแก้เฉลี่ย"
          value={s.avgResolutionHours === null ? '—' : `${s.avgResolutionHours} ชม.`}
          desc="ชั่วโมงทำการ"
        />
        <StatCard
          title="ความพึงพอใจ"
          value={s.csat.average === null ? '—' : `${s.csat.average} / 5`}
          desc={`${s.csat.responses} คะแนน`}
          tone="warning"
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card title="แจ้งใหม่ เทียบกับ แก้เสร็จ ต่อวัน">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trend.data ?? []}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={12} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="created"
                stroke="#2563eb"
                dot={false}
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="resolved"
                stroke="#16a34a"
                dot={false}
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card title="ตามสถานะ">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={s.byStatus.map((x) => ({ ...x, name: STATUS_LABEL[x.status] }))}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" fontSize={11} interval={0} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" name="งานแจ้งซ่อม">
                {s.byStatus.map((x) => (
                  <Cell key={x.status} fill={STATUS_COLOR[x.status]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="ตามหมวดหมู่">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={s.byCategory} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis type="number" allowDecimals={false} fontSize={12} />
              <YAxis type="category" dataKey="name" width={90} fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" name="งานแจ้งซ่อม" fill="#6366f1" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="ตามความสำคัญ">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={s.byPriority.map((x) => ({ ...x, name: PRIORITY_LABEL[x.priority] }))}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" fontSize={11} interval={0} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" name="งานแจ้งซ่อม">
                {s.byPriority.map((x) => (
                  <Cell key={x.priority} fill={PRIORITY_COLOR[x.priority]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="ภาระงานของช่าง">
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>ช่าง</th>
                  <th>งานค้าง</th>
                  <th>แก้ไขแล้ว</th>
                  <th>เกินกำหนด</th>
                  <th>เฉลี่ย (ชม.)</th>
                  <th>CSAT</th>
                </tr>
              </thead>
              <tbody>
                {techs.data?.map((t) => (
                  <tr key={t.id}>
                    <td>{t.fullName}</td>
                    <td>{t.activeTickets}</td>
                    <td>{t.resolvedInRange}</td>
                    <td className={t.overdue ? 'font-bold text-error' : ''}>{t.overdue}</td>
                    <td>{t.avgResolutionHours ?? '—'}</td>
                    <td>{t.avgCsat ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="ครุภัณฑ์ที่ซ่อมบ่อย">
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>ครุภัณฑ์</th>
                  <th>สถานที่</th>
                  <th>ซ่อม (ครั้ง)</th>
                  <th>ล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {top.data?.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link className="link" to={`/assets/${a.id}`}>
                        {a.assetTag}
                      </Link>
                      <div className="text-xs text-base-content/60">{a.name}</div>
                    </td>
                    <td className="text-sm">{a.locationName ?? '—'}</td>
                    <td className="font-bold">{a.repairCount}</td>
                    <td className="text-sm">{formatDate(a.lastRepairAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
