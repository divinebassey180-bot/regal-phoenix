import type { Metadata } from "next";
import { getPublicPortfolioData } from "@/lib/queries/public";
import { Navbar } from "@/components/public/Navbar";
import { HeroSection } from "@/components/public/HeroSection";
import { AboutSection } from "@/components/public/AboutSection";
import { ProjectsSection } from "@/components/public/ProjectsSection";
import { AchievementsSection } from "@/components/public/AchievementsSection";
import { ExperienceSection } from "@/components/public/ExperienceSection";
import { GallerySection } from "@/components/public/GallerySection";
import { ContactSection } from "@/components/public/ContactSection";
import { Footer } from "@/components/public/Footer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Archive Portfolio",
};

export default async function PortfolioArchivePage() {
  const { profile, categories, entries } = await getPublicPortfolioData();

  const projectEntries = entries.filter((e) => e.section === "projects");
  const achievementEntries = entries.filter(
    (e) => e.section === "achievements"
  );
  const experienceEntries = entries.filter((e) => e.section === "experience");

  const featuredEntry =
    entries.find((e) => e.is_featured) ?? entries[0] ?? null;

  return (
    <div className="min-h-dvh bg-[#0B0B0C] text-[#F3EFE6]">
      <Navbar
        brandName={profile.brand_name}
        profilePhotoUrl={profile.profile_photo_url}
      />
      <main>
        <HeroSection
          profile={profile}
          featuredEntry={featuredEntry}
          counts={{
            projects: projectEntries.length,
            achievements: achievementEntries.length,
            experience: experienceEntries.length,
          }}
        />
        <AboutSection profile={profile} />
        <ProjectsSection entries={projectEntries} categories={categories} />
        <AchievementsSection
          entries={achievementEntries}
          categories={categories}
        />
        <ExperienceSection entries={experienceEntries} />
        <GallerySection entries={entries} />
        <ContactSection profile={profile} />
      </main>
      <Footer brandName={profile.brand_name} />
    </div>
  );
}
