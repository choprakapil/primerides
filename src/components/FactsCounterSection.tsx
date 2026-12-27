"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface FactStatItem {
  value: number;
  decimals: number;
  suffix: string;
  label: string;
}

interface FactsCounterSectionProps {
  fleetCount: number;
  cityCount: number;
  embedded?: boolean;
  facts?: FactStatItem[];
}

const DEFAULT_FACTS: FactStatItem[] = [];

export default function FactsCounterSection({
  fleetCount,
  cityCount,
  embedded = false,
  facts,
}: FactsCounterSectionProps) {
  const stats = useMemo(
    () =>
      Array.isArray(facts)
        ? facts.map((item) => {
            const lower = (item.label || "").toLowerCase();
            if (item.value === 0 && lower.includes("fleet") && fleetCount > 0) {
              return { ...item, value: fleetCount };
            }
            if (item.value === 0 && (lower.includes("hub") || lower.includes("cit")) && cityCount > 0) {
              return { ...item, value: cityCount };
            }
            return item;
          })
        : DEFAULT_FACTS,
    [facts, fleetCount, cityCount]
  );
  const sectionRef = useRef<HTMLElement>(null);
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);
  const [started, setStarted] = useState(false);
  const [values, setValues] = useState<number[]>(() => stats.map(() => 0));
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || started) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setStarted(true);
        observer.disconnect();
      }
    }, { threshold: 0.28 });

    observer.observe(section);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    const currentStats = statsRef.current;
    if (!started || currentStats.length === 0) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setValues(currentStats.map((stat) => stat.value));
      return;
    }

    let frame = 0;
    const duration = 1100;
    const start = performance.now();
    const animate = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValues(currentStats.map((stat) => Number((stat.value * eased).toFixed(stat.decimals))));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [started, fleetCount, cityCount, facts]);

  if (stats.length === 0) return null;

  return (
    <section className={`home-facts-section${embedded ? " home-facts-section--embedded" : ""}`} ref={sectionRef} aria-label="PrimeRides in numbers">
      <div className="home-facts-stats">
        {stats.map((stat, index) => (
          <div className="home-fact" key={`${stat.label}-${index}`}>
            <div className="home-fact-copy">
              <div className="home-fact-value" aria-label={`${stat.label}: ${stat.value}${stat.suffix}`}>
                {(values[index] ?? 0).toFixed(stat.decimals ?? 0)}<span>{stat.suffix}</span>
              </div>
              <p className="home-fact-label">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
