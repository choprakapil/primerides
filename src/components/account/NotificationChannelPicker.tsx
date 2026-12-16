"use client";

import React, { useState } from "react";

interface NotificationChannelPickerProps {
  defaultValue?: "whatsapp" | "sms" | "both";
}

const OPTIONS: Array<{ value: "whatsapp" | "sms" | "both"; label: string }> = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "sms", label: "SMS" },
  { value: "both", label: "Both" },
];

export default function NotificationChannelPicker({
  defaultValue = "both",
}: NotificationChannelPickerProps) {
  const [selected, setSelected] = useState<"whatsapp" | "sms" | "both">(defaultValue);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }}>
      {OPTIONS.map((opt) => {
        const active = selected === opt.value;
        return (
          <label
            key={opt.value}
            onClick={() => setSelected(opt.value)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              height: "42px",
              padding: "0 10px",
              borderRadius: "11px",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
              margin: 0,
              transition: "all 150ms ease",
              border: active ? "1.5px solid #c59b27" : "1px solid #e2e8f0",
              backgroundColor: active ? "#fdf7e3" : "#f8fafc",
              color: active ? "#090e1a" : "#475569",
              boxShadow: active ? "0 2px 8px rgba(197, 155, 39, 0.14)" : "none",
            }}
          >
            <input
              type="radio"
              name="notificationChannel"
              value={opt.value}
              checked={active}
              onChange={() => setSelected(opt.value)}
              style={{ accentColor: "#c59b27", margin: 0, width: "14px", height: "14px", cursor: "pointer" }}
            />
            <span>{opt.label}</span>
          </label>
        );
      })}
    </div>
  );
}
