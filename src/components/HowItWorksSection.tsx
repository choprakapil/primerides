import React from "react";
import SiteIcon from "@/components/SiteIcon";

export interface ProcessStepItem {
  number: string;
  icon: string;
  title: string;
  description: string;
}

interface HowItWorksSectionProps {
  eyebrowIcon?: string;
  eyebrow?: string;
  title?: string;
  titleHighlight?: string;
  steps?: ProcessStepItem[];
}

export default function HowItWorksSection({
  eyebrowIcon,
  eyebrow,
  title,
  titleHighlight,
  steps: customSteps,
}: HowItWorksSectionProps = {}) {
  const steps = Array.isArray(customSteps) ? customSteps : [];
  if (steps.length === 0) return null;

  return (
    <div className="home-process" aria-labelledby="home-how-title">
      <div className="home-process-heading">
        <span className="section-subtitle-tag mb-2 d-inline-flex align-items-center gap-2">
          <SiteIcon icon={eyebrowIcon} fallback="Route" size={13} className="text-gold" />
          {eyebrow || "How We Work"}
        </span>
        <h2 id="home-how-title" className="section-title-large mb-0">
          {title || "Book Your Car in"}{" "}
          <span>{titleHighlight || "4 Easy Steps"}</span>
        </h2>
      </div>

      <div className="home-process-steps">
        {steps.map((step, index) => (
          <article className={`home-process-card${index === 0 ? " is-active" : ""}`} key={`${step.number}-${index}`}>
            <span className="home-process-icon" aria-hidden="true">
              <SiteIcon icon={step.icon} fallback="Car" size={24} />
            </span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
            <span className="home-process-number" aria-hidden="true">{step.number}</span>
          </article>
        ))}
      </div>
    </div>
  );
}
