import React from "react";
import PageHeader from "@/components/PageHeader";
import AboutSection from "@/components/AboutSection";
import VideoBanner from "@/components/VideoBanner";
import Testimonials from "@/components/Testimonials";
import { getAboutConfigAsync } from "@/server/settings";
import { getTestimonials } from "@/server/cms";
import { serializeForClient } from "@/server/utils/serialize-for-client";

export const metadata = {
  title: "About Primerides - Self-Drive Car Rental Company in Delhi NCR",
  description:
    "Learn about Primerides, Delhi NCR's trusted self-drive car rental company providing company-owned vehicles with unlimited KMs and doorstep airport delivery.",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AboutPage() {
  const [aboutConfig, liveTestimonials] = await Promise.all([
    getAboutConfigAsync(),
    getTestimonials(10).catch(() => []),
  ]);

  return (
    <>
      <PageHeader
        title="About Primerides"
        breadcrumb="About Us"
      />
      <AboutSection aboutConfig={aboutConfig} />
      <VideoBanner />
      <Testimonials initialTestimonials={serializeForClient(liveTestimonials)} />
    </>
  );
}
