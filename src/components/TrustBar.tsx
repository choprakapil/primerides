"use client";

import React from "react";
import { MotionIcon } from "motion-icons-react";

export interface TrustItemType {
  icon?: string;
  iconName?: string;
  animation?: "pulse" | "spin" | "bounce" | string;
  title: string;
  desc: string;
}

const DEFAULT_TRUST_ITEMS: TrustItemType[] = [
  {
    iconName: "Gauge",
    animation: "pulse",
    title: "Flexible KM Packages",
    desc: "Transparent 300 km, 450 km, 600 km & monthly plans",
  },
  {
    iconName: "MapPin",
    animation: "pulse",
    title: "Doorstep Delivery",
    desc: "To any home, office, or airport hub in NCR & Lucknow",
  },
  {
    iconName: "ShieldCheck",
    animation: "pulse",
    title: "Transparent Tariff & GST",
    desc: "Clear itemised breakdown with refundable security deposit",
  },
  {
    iconName: "Headphones",
    animation: "pulse",
    title: "24/7 Roadside Assistance",
    desc: "Round-the-clock emergency support across India",
  },
];

interface TrustBarProps {
  items?: TrustItemType[];
}

export default function TrustBar({ items }: TrustBarProps) {
  const displayItems = items && items.length > 0 ? items : DEFAULT_TRUST_ITEMS;

  return (
    <div
      className="trustbar-section section-alt"
      style={{
        paddingTop: 0,
        paddingBottom: "55px",
        borderTop: "none",
        borderBottom: "1px solid #e2e8f0",
        backgroundColor: "#f8fafc",
      }}
    >
      <div className="container">
        <div className="row g-4">
          {displayItems.map((item, idx) => (
            <div key={idx} className="col-lg-3 col-md-6">
              <div
                className="trust-item d-flex align-items-center gap-3 p-3 rounded-4 h-100"
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.02)",
                  transition: "all 0.3s ease",
                  cursor: "default",
                }}
              >
                <div
                  style={{
                    width: "50px",
                    height: "50px",
                    borderRadius: "14px",
                    background: "rgba(197, 155, 39, 0.12)",
                    color: "var(--primary-color)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    overflow: "hidden",
                  }}
                >
                  <MotionIcon
                    name={(item.iconName || (item as any).icon || "ShieldCheck") as any}
                    animation={(item.animation || "pulse") as any}
                    trigger="always"
                    size={22}
                    color="#c59b27"
                  />
                </div>
                <div>
                  <h6 className="mb-1 fw-bold" style={{ color: "var(--text-heading)", fontSize: "15px" }}>
                    {item.title}
                  </h6>
                  <p className="mb-0 text-muted" style={{ fontSize: "13px", lineHeight: 1.4 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
