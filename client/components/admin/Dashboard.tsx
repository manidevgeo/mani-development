"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";
import { useNow } from "@/hooks/useNow";
import {
  ArrowUpRight,
  Building2,
  FilePlus2,
  Image as ImageIcon,
  Inbox,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { Panel, PageHeader } from "@/components/admin/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAdminSession } from "@/hooks/useAdminSession";
import { useApiData } from "@/hooks/useApiData";
import { AREAS, can, canUseMedia } from "@/lib/access";
import type { DashboardData, ProjectStatus } from "@/lib/api";
import { INQUIRY_STATUS_LABEL, STATUS_LABEL, cx, timeAgo } from "@/lib/format";
import { useT } from "@/components/admin/i18n";
import { msg } from "@/i18n/admin";

const ChartSkeleton = () => (
  <div className="h-52 animate-pulse rounded bg-paper-2" />
);
const StatusChart = dynamic(
  () => import("./DashboardCharts").then((m) => m.StatusChart),
  { ssr: false, loading: ChartSkeleton },
);
const InquiriesChart = dynamic(
  () => import("./DashboardCharts").then((m) => m.InquiriesChart),
  { ssr: false, loading: ChartSkeleton },
);

const MONTHS = [
  msg("Jan"),
  msg("Feb"),
  msg("Mar"),
  msg("Apr"),
  msg("May"),
  msg("Jun"),
  msg("Jul"),
  msg("Aug"),
  msg("Sep"),
  msg("Oct"),
  msg("Nov"),
  msg("Dec"),
];

export function Dashboard() {
  const t = useT();
  const { data, error, reload } = useApiData<DashboardData>(
    "/api/admin/dashboard",
  );
  const now = useNow();
  // The server leaves out what the role may not see; the screen leaves out those sections too.
  const role = useAdminSession()?.role;
  const seesProjects = can(role, "projects");
  const seesInquiries = can(role, "inquiries");

  const statusData = useMemo(
    () =>
      (Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => ({
        label: t(STATUS_LABEL[s]),
        value: data?.projects?.byStatus[s] ?? 0,
      })),
    [data, t],
  );
  // "2026-11" → "Nov"; the server counts the last six calendar months.
  const monthly = useMemo(
    () =>
      (data?.inquiries?.perMonth ?? []).map((m) => ({
        label: t(MONTHS[Number(m.month.slice(5, 7)) - 1] ?? m.month),
        value: m.count,
      })),
    [data, t],
  );

  if (error) {
    return (
      <>
        <PageHeader title={t("Overview")} />
        <Panel bodyClassName="px-6 py-14 text-center">
          <p className="text-[0.9rem] text-danger">{error.message}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>{t("Try again")}</Button>
        </Panel>
      </>
    );
  }

  const ps = data?.projects?.byStatus;
  const qs = data?.inquiries?.byStatus;
  const n = (v: number | undefined) => (data ? (v ?? 0) : "–");
  const recentInquiries = data?.recentInquiries ?? [];
  const recentProjects = data?.recentProjects ?? [];
  const activity = data?.activity ?? [];
  const tiles: {
    label: string;
    value: number | string;
    note: string;
    href: string;
  }[] = [
    ...(seesProjects
      ? [
          {
            label: t("Total projects"),
            value: n(data?.projects?.total),
            note: t("{value} in planning", { value: n(ps?.planning) }),
            href: "/admin/projects",
          },
          {
            label: t("Active projects"),
            value: n(ps?.["in-progress"]),
            note: t("Under construction"),
            href: "/admin/projects?status=in-progress",
          },
          {
            label: t("Completed"),
            value: n(ps?.completed),
            note: t("Delivered to clients"),
            href: "/admin/projects?status=completed",
          },
        ]
      : []),
    ...(seesInquiries
      ? [
          {
            label: t("Total inquiries"),
            value: n(data?.inquiries?.total),
            note: t("{value} in progress", { value: n(qs?.["in-progress"]) }),
            href: "/admin/inquiries",
          },
          {
            label: t("New inquiries"),
            value: n(qs?.new),
            note: qs?.new ? t("Awaiting first reply") : t("Inbox clear"),
            href: "/admin/inquiries?status=new",
          },
        ]
      : []),
  ];

  const shortcuts: {
    label: string;
    href: string;
    icon: LucideIcon;
    show: boolean;
  }[] = [
    {
      label: t("Add a project"),
      href: "/admin/projects/new",
      icon: FilePlus2,
      show: can(role, "projects", "edit"),
    },
    {
      label: t("Review inquiries"),
      href: "/admin/inquiries",
      icon: Inbox,
      show: seesInquiries,
    },
    {
      label: t("Upload media"),
      href: "/admin/media",
      icon: ImageIcon,
      show: can(role, "media") || canUseMedia(role),
    },
    {
      label: t("Company settings"),
      href: "/admin/settings",
      icon: Settings,
      show: can(role, "settings"),
    },
  ];
  const myShortcuts = shortcuts.filter((s) => s.show);
  // A role without projects or inquiries gets a short list of what it can open instead.
  const myAreas = AREAS.filter((a) => can(role, a.key));

  return (
    <>
      <PageHeader
        title={t("Overview")}
        description={
          seesProjects || seesInquiries
            ? t("Portfolio, pipeline and inbox at a glance.")
            : t("Signed in as {value}.", { value: role?.name ?? "" })
        }
        actions={
          can(role, "projects", "edit") ? (
            <ButtonLink href="/admin/projects/new" size="sm">{t("New project")}</ButtonLink>
          ) : undefined
        }
      />

      {!seesProjects && !seesInquiries && role && (
        <Panel title={t("What you can open")} bodyClassName="p-3">
          {myAreas.length === 0 ? (
            <p className="px-2 py-6 text-center text-[0.88rem] text-muted">{t("Your role doesn't include any area yet. Ask an Owner to change it.")}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {myAreas.map((a) => (
                <li key={a.key}>
                  <Link
                    href={a.href}
                    className="flex h-full flex-col gap-1 border border-line p-4 transition-colors hover:border-ink"
                  >
                    <span className="flex items-center justify-between text-[0.9rem] font-medium">
                      {a.label}
                      <span className="t-meta text-muted">
                        {role.permissions[a.key] === "edit"
                          ? t("Can edit")
                          : t("View only")}
                      </span>
                    </span>
                    <span className="text-[0.82rem] text-muted">{a.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tiles.length > 0 && (
        <ul
          className={cx(
            "grid grid-cols-2 gap-3",
            tiles.length === 5
              ? "md:grid-cols-3 xl:grid-cols-5"
              : tiles.length === 3
                ? "md:grid-cols-3"
                : "",
          )}
        >
          {tiles.map((tile, i) => (
            <li
              key={tile.label}
              className={
                tiles.length === 5 && i === 4
                  ? "col-span-2 md:col-span-1"
                  : tiles.length === 3 && i === 2
                    ? "col-span-2 md:col-span-1"
                    : undefined
              }
            >
              <Link
                href={tile.href}
                className="group block h-full rounded-md border border-line bg-card p-4 transition-colors hover:border-line-strong sm:p-5"
              >
                <p className="flex items-center justify-between text-[0.8rem] text-muted">
                  {tile.label}
                  <ArrowUpRight
                    aria-hidden
                    className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </p>
                <p className="mt-3 font-display text-[2.4rem] leading-none tabular-nums">
                  {tile.value}
                </p>
                <p className="mt-2 text-[0.78rem] text-muted">{tile.note}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(seesProjects || seesInquiries) && (
        <div
          className={cx(
            "mt-6 grid gap-6",
            seesProjects && seesInquiries && "xl:grid-cols-2",
          )}
        >
          {seesProjects && (
            <Panel title={t("Projects by status")} bodyClassName="p-5">
              {data ? <StatusChart data={statusData} /> : <ChartSkeleton />}
            </Panel>
          )}
          {seesInquiries && (
            <Panel title={t("Inquiries per month")} bodyClassName="p-5">
              {data ? <InquiriesChart data={monthly} /> : <ChartSkeleton />}
            </Panel>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {seesInquiries && (
          <Panel
            title={t("Recent inquiries")}
            className="xl:col-span-2"
            action={
              <Link
                href="/admin/inquiries"
                className="text-[0.82rem] text-muted hover:text-ink"
              >{t("View all")}</Link>
            }
          >
            {data && recentInquiries.length === 0 && (
              <p className="px-5 py-8 text-center text-[0.85rem] text-muted">{t("No inquiries yet.")}</p>
            )}
            <ul>
              {recentInquiries.map((q) => (
                <li key={q.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/admin/inquiries?id=${q.id}`}
                    className="flex items-center gap-4 px-5 py-3.5 hover:bg-paper/60"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 text-[0.75rem] font-semibold">
                      {q.name
                        .split(" ")
                        .map((x) => x[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9rem] font-medium">
                        {q.name}
                      </span>
                      <span className="block truncate text-[0.82rem] text-muted">
                        {q.subject}
                      </span>
                    </span>
                    <span className="hidden text-[0.78rem] text-muted sm:block">
                      {now ? timeAgo(q.createdAt, now, t) : ""}
                    </span>
                    <StatusBadge status={q.status} kind="inquiry" label={t(INQUIRY_STATUS_LABEL[q.status])} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {myShortcuts.length > 0 && (
          <Panel
            title={t("Shortcuts")}
            className={cx(!seesInquiries && "xl:col-span-3")}
            bodyClassName={cx(
              "grid grid-cols-2 gap-2 p-3",
              !seesInquiries && "md:grid-cols-4",
            )}
          >
            {myShortcuts.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="flex flex-col gap-3 border border-line p-4 text-[0.85rem] transition-colors hover:border-ink"
              >
                <s.icon
                  aria-hidden
                  className="size-5 text-accent-fg"
                  strokeWidth={1.6}
                />
                {s.label}
              </Link>
            ))}
          </Panel>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {seesProjects && (
          <Panel title={t("Recent project updates")} className="xl:col-span-2">
            <ul>
              {recentProjects.map((p) => (
                <li key={p.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/admin/projects/${p.id}/edit`}
                    className="flex items-center gap-4 px-5 py-3.5 hover:bg-paper/60"
                  >
                    <Building2
                      aria-hidden
                      className="size-4.5 shrink-0 text-muted"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9rem] font-medium">
                        {p.title}
                      </span>
                      <span className="block truncate text-[0.82rem] text-muted">
                        {p.location}
                      </span>
                    </span>
                    <span className="hidden w-28 sm:block">
                      <span className="block h-1 overflow-hidden rounded-full bg-line">
                        <span
                          className="block h-full rounded-full bg-ink"
                          style={{ width: `${p.progress}%` }}
                        />
                      </span>
                      <span className="t-meta mt-1 block text-right text-muted">
                        {p.progress}%
                      </span>
                    </span>
                    <StatusBadge status={p.status} label={t(STATUS_LABEL[p.status])} className="max-sm:hidden" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel
          title={t("Activity")}
          className={cx(!seesProjects && "xl:col-span-3")}
        >
          <ol className="max-h-96 overflow-y-auto px-5 py-2">
            {data && activity.length === 0 && (
              <li className="py-6 text-center text-[0.85rem] text-muted">{t("Nothing yet.")}</li>
            )}
            {activity.slice(0, 12).map((a) => (
              <li
                key={a.id}
                className="relative border-l border-line py-2.5 pl-4"
              >
                <span
                  aria-hidden
                  className="absolute top-4 -left-[3.5px] size-1.5 rounded-full bg-accent"
                />
                <p className="text-[0.85rem]">{a.message}</p>
                <p className="t-meta mt-0.5 text-muted">
                  {now ? timeAgo(a.at, now, t) : ""}
                </p>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}
