import type { SiteProfile } from "@/types/portfolio";

export function AboutSection({ profile }: { profile: SiteProfile }) {
  return (
    <section
      id="about"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
            01 / About
          </p>
          <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-3xl">
            {profile.about_heading}
          </h2>
          {profile.roles.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {profile.roles.map((role) => (
                <span
                  key={role}
                  className="border border-[#B08D57]/30 bg-[#242426]/60 px-3 py-1 text-xs tracking-wide text-[#E6D5B8]"
                >
                  {role}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          <div className="border-l border-[#B08D57]/25 pl-6 sm:pl-8">
            <p className="whitespace-pre-line text-base leading-8 text-[#D8D1C4] sm:text-lg sm:leading-8">
              {profile.about_body}
            </p>
            {profile.location && (
              <p className="mt-6 text-xs tracking-[0.18em] text-[#B08D57] uppercase">
                Based in {profile.location}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
