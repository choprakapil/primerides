import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBlogs, getBlogBySlug } from "@/server/cms";
import { getFleetCars } from "@/server/fleet";
import PageHeader from "@/components/PageHeader";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { getSiteSettingsAsync } from "@/server/settings";
import {
  Calendar,
  Clock,
  ArrowRight,
  Car,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateStaticParams() {
  const blogs = await getBlogs();
  return blogs.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);

  if (!post) {
    return buildPageMetadata(`/blogs/${slug}`, {
      title: "Blog Article - PrimeRides",
      description: "Travel guides, road trip itineraries, and luxury self-drive stories from PrimeRides.",
    });
  }

  return buildPageMetadata(`/blogs/${slug}`, {
    title: `${post.title} | PrimeRides Travel Desk`,
    description:
      post.summary || `Read about ${post.title} on PrimeRides travel desk.`,
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [post, allBlogs, fleet, siteSettings, seoMeta] = await Promise.all([
    getBlogBySlug(slug),
    getBlogs(),
    getFleetCars(),
    getSiteSettingsAsync(),
    getPageMeta(`/blogs/${slug}`),
  ]);

  if (!post) {
    notFound();
  }

  const waDigits = (siteSettings.whatsappRaw || siteSettings.phoneRaw || "919045301702").replace(/[^0-9]/g, "") || "919045301702";

  // Related blogs
  const relatedBlogs = (allBlogs || [])
    .filter((b) => b?.slug && b.slug !== slug)
    .slice(0, 3);

  // Recommended car from fleet (e.g. Fortuner, Thar, or Innova) with safe empty fleet fallback
  const safeFleet = Array.isArray(fleet) ? fleet : [];
  const recommendedCar =
    safeFleet.find(
      (c) =>
        c?.slug &&
        (c.slug.includes("fortuner") ||
          c.slug.includes("thar") ||
          c.slug.includes("innova"))
    ) ||
    safeFleet[0] ||
    null;

  return (
    <div className="pr-blog-detail min-h-screen bg-[#fafbfc] text-slate-900 pt-20 sm:pt-28 pb-16 font-sans">
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <div className="container space-y-5 sm:space-y-6">
        {/* Breadcrumb Bar */}
        <PageHeader
          title={post.title}
          breadcrumb={post.title}
          parentHref="/blogs"
          parentLabel="Travel Guides"
          containerClassName="p-0 bg-transparent"
          flush
        />

        {/* Article Header */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-900 border border-amber-200 whitespace-nowrap">
              {post.categoryName || "Road Trip Guide"}
            </span>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>{post.readTime}</span>
            </span>
          </div>

          <h1 className="pr-blog-title font-extrabold text-slate-900 tracking-tight font-heading m-0">
            {post.title}
          </h1>

          {post.summary && (
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal max-w-4xl m-0">
              {post.summary}
            </p>
          )}

          {/* Author & Date Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#090e1a] text-[#f7d58b] font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
                {post.authorName ? post.authorName.charAt(0) : "P"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 m-0 truncate">
                  {post.authorName || "PrimeRides Travel Desk"}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span>{post.publishedAt}</span>
                  </span>
                  <span>•</span>
                  <span>Verified Route Guide</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/cars"
                className="modern-card-btn !py-2 !px-4 !text-xs whitespace-nowrap shrink-0"
              >
                <Car className="w-3.5 h-3.5 shrink-0 mr-1.5" />
                <span>Rent a Car For This Trip</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Editorial Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          {/* Main Article Body (8 cols) */}
          <div className="lg:col-span-8 space-y-4 sm:space-y-5">
            {/* Hero Image */}
            <div className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-md border border-slate-200/80 bg-slate-100 aspect-[16/9]">
              <img
                src={post.featuredImage || "/assets/img/blog/2.jpg"}
                alt={post.title || "PrimeRides Travel Article Featured Image"}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Quick Route Summary Card */}
            <div className="pr-blog-summary-bar grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-white border border-slate-200 shadow-2xs">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Trip Duration
                </span>
                <p className="mb-0 text-xs sm:text-sm font-extrabold text-slate-900">3 Days / Weekend</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Corridor Hub
                </span>
                <p className="mb-0 text-xs sm:text-sm font-extrabold text-slate-900">Delhi NCR Starting</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Toll &amp; Fastag
                </span>
                <p className="mb-0 text-xs sm:text-sm font-extrabold text-emerald-600">Auto FASTag Active</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Best Vehicle
                </span>
                <p className="mb-0 text-xs sm:text-sm font-extrabold text-amber-700">4x4 SUV / Innova</p>
              </div>
            </div>

            {/* Main Article Body */}
            <article className="pr-blog-article bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-2xs p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-5">
              {/<[a-z][\s\S]*>/i.test(post.content || "") ? (
                <div
                  className="seo-rich-html-body prose prose-slate max-w-none text-slate-700 text-sm sm:text-[15px] leading-relaxed"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRichHtml(post.content || ""),
                  }}
                />
              ) : (
                <div className="prose prose-slate max-w-none space-y-4 text-slate-700 text-sm sm:text-[15px] leading-relaxed">
                  {(post.content || "").split("\n\n").map((block, idx) => {
                    const trimmed = block.trim();
                    if (!trimmed) return null;

                    // Heading 1/2/3/4
                    if (/^#{1,4}\s+/.test(trimmed)) {
                      const headingText = trimmed.replace(/^#{1,4}\s+/, "");
                      return (
                        <div key={idx} className="pt-3.5 border-t border-slate-100 first:pt-0 first:border-none">
                          <h2 className="pr-blog-section-heading font-bold text-[#090e1a] tracking-tight flex items-center gap-2.5 m-0 font-heading">
                            <span className="w-1 h-5 rounded-full bg-[#c59b27] inline-block shrink-0" />
                            <span>{headingText}</span>
                          </h2>
                        </div>
                      );
                    }

                    // Divider
                    if (trimmed === "---") {
                      return <hr key={idx} className="border-slate-200 my-4" />;
                    }

                    // Bullet points or list
                    if (trimmed.startsWith("- ") || trimmed.startsWith("* ") || /^\d+\.\s+/.test(trimmed)) {
                      const lines = trimmed.split("\n");
                      return (
                        <div
                          key={idx}
                          className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2"
                        >
                          {lines.map((line, lIdx) => (
                            <div key={lIdx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span
                                dangerouslySetInnerHTML={{
                                  __html: sanitizeRichHtml(
                                    line
                                      .replace(/^[-*]\s+|\d+\.\s+/, "")
                                      .replace(/\*\*(.*?)\*\*/g, "<strong class='text-slate-900 font-bold'>$1</strong>")
                                  ),
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      );
                    }

                    // Normal Paragraph
                    return (
                      <p
                        key={idx}
                        className="leading-relaxed m-0 text-slate-700"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeRichHtml(
                            trimmed.replace(
                              /\*\*(.*?)\*\*/g,
                              "<strong class='text-slate-900 font-bold'>$1</strong>"
                            )
                          ),
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </article>
          </div>

          {/* Sticky Sidebar (4 cols) */}
          <aside className="lg:col-span-4 space-y-4 sm:space-y-5 lg:sticky lg:top-28">
            {/* Recommended Fleet Vehicle Card */}
            {recommendedCar ? (
              <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                    Recommended Self-Drive Vehicle
                  </span>
                </div>
                <div className="aspect-[16/10] rounded-xl sm:rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80">
                  <img
                    src={recommendedCar.primary_image || "/assets/img/cars/1.jpg"}
                    alt={`${recommendedCar.name || "Recommended"} Vehicle`}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-1">
                  <h4 className="pr-blog-sidebar-heading font-bold text-[#090e1a] font-heading m-0">
                    {recommendedCar.name}
                  </h4>
                  <p className="text-xs text-slate-500 m-0">
                    {recommendedCar.transmission} • {recommendedCar.fuel_type} • {recommendedCar.seats} Seats
                  </p>
                  <p className="text-sm font-extrabold text-[#936e16] pt-1 m-0">
                    Starting from ₹{Number(recommendedCar.price_per_day || 2500).toLocaleString("en-IN")}<span className="text-xs font-normal text-slate-500"> / 300 km</span>
                  </p>
                </div>
                <Link
                  href={recommendedCar.slug ? `/cars/${recommendedCar.slug}` : "/cars"}
                  className="modern-card-btn w-full flex items-center justify-center gap-1.5 text-decoration-none whitespace-nowrap"
                >
                  <span>Book This Car</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-2xs space-y-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#090e1a] text-[#f7d58b] flex items-center justify-center">
                  <Car className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#936e16] block">
                    Verified Self-Drive Fleet
                  </span>
                  <h4 className="pr-blog-sidebar-heading font-bold text-[#090e1a] m-0">Explore All Available Vehicles</h4>
                  <p className="text-xs text-slate-500 m-0">Explore 50+ SUVs and sedans ready for doorstep delivery.</p>
                </div>
                <Link
                  href="/cars"
                  className="modern-card-btn w-full flex items-center justify-center gap-1.5 text-decoration-none whitespace-nowrap"
                >
                  <span>View Fleet Inventory</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            )}

            {/* Travel Concierge Tip Box */}
            <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-[#090e1a] text-white space-y-2.5 shadow-md border border-[#1a2333]">
              <div className="flex items-center gap-2 text-[#f7d58b] font-bold text-xs uppercase tracking-wider">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Prime Concierge Tip</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed m-0">
                Before ascending hill ghats or driving on national expressways, ensure cold tyre pressure is calibrated. All PrimeRides vehicles are thoroughly inspected, equipped with high-speed FASTag, and backed by 24/7 roadside assistance.
              </p>
              <div className="pt-2.5 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
                <span>24/7 Roadside Assistance</span>
                <span className="text-emerald-400 font-semibold">Active</span>
              </div>
            </div>

            {/* Instant WhatsApp Support Card */}
            <div className="pr-blog-concierge-box rounded-2xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="mb-0.5 text-xs font-bold text-slate-900">Need Route Advice?</p>
                <p className="mb-0 text-[11px] text-slate-500">Talk to our fleet travel concierge.</p>
              </div>
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi PrimeRides, I am reading "${post.title}" and want to plan a trip.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 whitespace-nowrap px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors text-decoration-none"
              >
                WhatsApp Us
              </a>
            </div>
          </aside>
        </div>

        {/* Related Articles */}
        {relatedBlogs.length > 0 && (
          <div className="pt-7 sm:pt-8 border-t border-slate-200 space-y-5">
            <div className="flex flex-wrap sm:flex-nowrap items-end justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#936e16] block">
                  Keep Exploring
                </span>
                <h3 className="pr-blog-related-heading font-extrabold text-[#0b0f19] font-heading mt-0.5 mb-0">
                  More Travel Guides &amp; Itineraries
                </h3>
              </div>
              <Link
                href="/blogs"
                className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b27]/45 bg-[#fffdf7] text-xs font-bold text-[#936e16] hover:bg-[#090e1a] hover:text-[#f7d58b] hover:border-[#090e1a] transition-colors text-decoration-none"
              >
                <span>View All Articles</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            </div>

            <div className="row g-4">
              {relatedBlogs.map((b) => (
                <div key={b.id} className="col-12 col-md-6 col-lg-4">
                  <article className="blog-card-prime h-100">
                    <div className="blog-thumb">
                      <img
                        src={b.featuredImage || "/assets/img/blog/1.jpg"}
                        alt={b.title || "Related Travel Guide Article"}
                        loading="lazy"
                      />
                      <span className="blog-tag-pill">
                        {b.categoryName}
                      </span>
                    </div>
                    <div className="blog-body flex-grow-1 d-flex flex-column justify-content-between">
                      <div>
                        <div className="blog-meta">
                          <span className="blog-meta-date">
                            <i className="fa-regular fa-calendar me-1"></i> {b.publishedAt}
                          </span>
                          <span className="blog-meta-read-time">
                            <i className="fa-regular fa-clock me-1"></i> {b.readTime || "5 min read"}
                          </span>
                        </div>
                        <h3 className="blog-title">
                          <Link href={`/blogs/${b.slug}`}>
                            {b.title}
                          </Link>
                        </h3>
                        <p className="blog-excerpt">{b.summary}</p>
                      </div>
                      <div className="blog-footer mt-3 pt-2">
                        <Link
                          href={`/blogs/${b.slug}`}
                          className="blog-link"
                        >
                          <span>Read Article</span>
                          <i className="fa-solid fa-arrow-right ms-1.5" aria-hidden="true"></i>
                        </Link>
                      </div>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
