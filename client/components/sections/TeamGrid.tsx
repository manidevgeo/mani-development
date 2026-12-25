import { SiteBox, SiteImg, SiteOrdered, SiteText } from "@/components/site-edit/SiteEdit";
import { Reveal } from "@/components/ui/Reveal";
import { getT } from "@/i18n/server";
import { getTeam } from "@/lib/public-api";

export async function TeamGrid() {
  const { t, locale } = await getT("about");
  const team = await getTeam(locale);
  if (!team.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-[1.125rem] md:grid-cols-3 lg:grid-cols-4">
      <SiteOrdered kind="team" items={team.map((m, i) => ({ id: m.id, card: (
        <Reveal as="li" delay={(i % 4) * 70}>
          <SiteBox k={`team.${m.id}.card`} className="glass group h-full overflow-hidden">
          <div className="relative aspect-[4/5] overflow-hidden">
            <SiteImg
              k={`team.${m.id}.photo`}
              src={m.photo.src}
              alt={t("team.portraitAlt", { name: m.name })}
              sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 48vw"
              imgClassName="grayscale-[85%] transition-[filter,transform] duration-700 ease-(--ease-arch) group-hover:grayscale-0 group-hover:scale-[1.03]"
            />
          </div>
          <div className="p-4 sm:p-5">
            <h3 className="text-[1rem] font-semibold"><SiteText k={`team.${m.id}.name`}>{m.name}</SiteText></h3>
            <p className="t-meta mt-1 text-[var(--gold-soft)]"><SiteText k={`team.${m.id}.role`}>{m.role}</SiteText></p>
            {m.bio && <p className="mt-2 text-[0.88rem] leading-relaxed text-ink-soft"><SiteText k={`team.${m.id}.bio`} multiline>{m.bio}</SiteText></p>}
          </div>
          </SiteBox>
        </Reveal>
      ) }))} />
    </ul>
  );
}
