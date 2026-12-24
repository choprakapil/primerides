"use client";

import React from "react";
import SiteIcon from "@/components/SiteIcon";

export interface TrustItemType {
  icon?: string;
  iconName?: string;
  animation?: "pulse" | "spin" | "bounce" | string;
  title: string;
  desc: string;
}

interface TrustBarProps {
  items?: TrustItemType[];
}

export default function TrustBar({ items }: TrustBarProps) {
  const displayItems = Array.isArray(items) ? items : [];
  if (displayItems.length === 0) return null;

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
                    color: "#c59b27",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    overflow: "hidden",
                  }}
                >
                  <SiteIcon
                    icon={item.iconName || item.icon}
                    fallback="ShieldCheck"
                    size={22}
                    className="text-gold"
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
