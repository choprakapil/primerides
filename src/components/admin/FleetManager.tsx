"use client";

import React, { useState, useEffect } from "react";
import {
  Car as CarIcon,
  Copy,
  Plus,
  MapPin,
  Edit2,
  Trash2,
  X,
  Check,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Fuel,
  Gauge,
  Users,
  ExternalLink,
  Search,
  Tag,
  Globe,
  Zap,
  Calendar,
  Image as ImageIcon,
  Layers,
  Award,
  ShieldCheck,
  Eye,
  CheckCircle2,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminCard,
  AdminModal,
  AdminBadge,
  AdminEmptyState,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  AdminCheckbox,
  AdminImageUpload,
  AdminPagination,
} from "@/components/admin/ui";
import TrendArrowBadge from "./ui/TrendArrowBadge";

interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  sort_order?: number;
  is_active?: boolean;
  _count?: { cars: number };
}

interface Location {
  id: number;
  name: string;
  city: string;
  slug: string;
}

interface RentalPlan {
  id?: number;
  name: string;
  plan_type: string;
  free_km: number;
  price: number;
  extra_km_rate: number;
  security_deposit: number;
  duration_days: number;
}

interface CarData {
  id: number;
  name: string;
  slug: string;
  brand: string;
  category_id: number;
  category?: Category | null;
  location_id?: number | null;
  location?: Location | null;
  price_per_day: number | string;
  security_deposit?: number | string | null;
  transmission: string;
  seats: number;
  fuel_type: string;
  engine_hp?: number | null;
  model_year?: string | null;
  primary_image: string;
  badge?: string | null;
  description?: string | null;
  is_available: boolean;
  fleet_count?: number;
  rental_mode?: string;
  chauffeur_rate_per_day?: number | null;
  rental_plans?: RentalPlan[];
}

interface FleetManagerProps {
  initialCars: CarData[];
  categories: Category[];
  locations: Location[];
  defaultChauffeurRate?: number;
}

interface FleetCarCardProps {
  car: CarData;
  serialNumber?: number;
  onEdit: (car: CarData) => void;
  onDelete: (id: number, name: string) => void;
  onPublishToHub: (car: CarData) => void;
}

function FleetCarCard({ car, serialNumber, onEdit, onDelete, onPublishToHub }: FleetCarCardProps) {
  const [selectedPlanIdx, setSelectedPlanIdx] = useState<number>(0);

  const basePrice =
    typeof car.price_per_day === "string"
      ? parseFloat(car.price_per_day) || 2500
      : Number(car.price_per_day) || 2500;
  const deposit =
    typeof car.security_deposit === "string"
      ? parseFloat(car.security_deposit) || 5000
      : Number(car.security_deposit) || 5000;

  const fallbackPlans: RentalPlan[] = [
    {
      name: "300 km Package",
      plan_type: "km_package",
      free_km: 300,
      price: basePrice,
      extra_km_rate: 7,
      security_deposit: deposit,
      duration_days: 1,
    },
    {
      name: "450 km Package",
      plan_type: "km_package",
      free_km: 450,
      price: Math.round(basePrice * 1.2),
      extra_km_rate: 7,
      security_deposit: deposit,
      duration_days: 1,
    },
    {
      name: "600 km Package",
      plan_type: "km_package",
      free_km: 600,
      price: Math.round(basePrice * 1.5),
      extra_km_rate: 7,
      security_deposit: deposit,
      duration_days: 1,
    },
    {
      name: "Monthly Flat Package",
      plan_type: "monthly_plan",
      free_km: 5000,
      price: Math.round(basePrice * 16),
      extra_km_rate: 7,
      security_deposit: deposit,
      duration_days: 30,
    },
  ];

  const plans = car.rental_plans && car.rental_plans.length > 0 ? car.rental_plans : fallbackPlans;
  const currentPlan = plans[selectedPlanIdx] || plans[0] || fallbackPlans[0];

  return (
    <div className="modern-car-card d-flex flex-column h-100 position-relative">
      {/* Car Image Preview */}
      <div className="modern-car-img-box position-relative">
        <img
          src={car.primary_image || "/assets/img/cars/1.jpg"}
          alt={car.name}
          className="modern-car-img"
        />

        {/* Serial Number + Optional Admin-Assigned Card Tag on Top Left */}
        <div className="position-absolute top-0 start-0 m-2 d-flex align-items-center gap-1.5 z-10">
          {typeof serialNumber === "number" && (
            <span className="backdrop-blur-md bg-[#090e1a]/90 text-[#f7d58b] border border-[#c59b27]/50 shadow-xs rounded-full px-2.5 py-1 text-[11px] font-mono font-extrabold">
              #{String(serialNumber).padStart(2, "0")}
            </span>
          )}
          {typeof car.badge === "string" && car.badge.trim() ? (
            <span className="modern-car-badge">
              {car.badge.trim()}
            </span>
          ) : null}
        </div>

        {/* Hub & Availability Status Pill on Top Right */}
        <div className="position-absolute top-0 end-0 m-2 d-flex align-items-center gap-1.5 z-10">
          {car.location && (
            <span className="backdrop-blur-md bg-white/95 text-slate-800 border border-slate-200/70 shadow-xs rounded-full px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#c59b27]" />
              <span>{car.location.city}</span>
            </span>
          )}
          <span
            className={`backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs inline-flex items-center gap-1.5 ${
              car.is_available
                ? "bg-emerald-600 text-white border border-emerald-400/40"
                : "bg-slate-900/85 text-slate-300 border border-white/20"
            }`}
          >
            {car.is_available && (
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            )}
            <span>{car.is_available ? "Available" : "Inactive"}</span>
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="modern-car-body d-flex flex-column flex-grow-1 justify-content-between">
        <div>
          {/* Brand & Category Subtitle */}
          <div className="d-flex align-items-center flex-wrap gap-1 text-[11px] font-bold text-uppercase text-muted mb-1">
            <span className="text-[#c59b27]">{car.brand}</span>
            <span>•</span>
            <span>{car.category?.name || "Luxury"}</span>
            <span>•</span>
            <span>{car.fleet_count || 1} Units</span>
            <span>•</span>
            <span className="text-[#1c274c]">
              {car.rental_mode === "self_drive"
                ? "Self-Drive Only"
                : car.rental_mode === "chauffeur"
                ? "Chauffeur Only"
                : "Self-Drive / Chauffeur"}
            </span>
          </div>

          {/* Car Title */}
          <h3 className="modern-car-name mb-2" title={car.name}>
            {car.name}
          </h3>

          {/* Specs Row: Transmission, Fuel, Seats, Car Model */}
          <div className="modern-car-specs d-flex align-items-center gap-3 mb-2">
            <span className="spec-item d-flex align-items-center gap-1">
              <Gauge aria-hidden="true" />
              <span>{car.transmission}</span>
            </span>
            <span className="spec-item d-flex align-items-center gap-1">
              <Fuel aria-hidden="true" />
              <span>{car.fuel_type}</span>
            </span>
            <span className="spec-item d-flex align-items-center gap-1">
              <Users aria-hidden="true" />
              <span>{car.seats} Seats</span>
            </span>
            {car.model_year && (
              <span className="spec-item d-flex align-items-center gap-1">
                <CarIcon aria-hidden="true" />
                <span>{car.model_year}</span>
              </span>
            )}
          </div>

          {/* Price Line */}
          <div className="modern-car-price mb-2">
            <span className="price-val">₹{Number(currentPlan.price).toLocaleString("en-IN")}</span>
            <span className="price-unit"> / {currentPlan.free_km} km</span>
            <span className="ms-2 text-xs text-muted font-normal">(Dep: ₹{deposit.toLocaleString("en-IN")})</span>
          </div>

          {/* KM Packages Interactive Selector */}
          <div className="modern-km-packages d-flex align-items-center gap-1 mb-3">
            {plans.slice(0, 3).map((plan, idx) => {
              const isSelected = selectedPlanIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`km-pill-btn ${isSelected ? "active" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedPlanIdx(idx)}
                >
                  <span className={`km-checkbox ${isSelected ? "checked" : ""}`} aria-hidden="true">
                    {isSelected && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                  </span>
                  <span>{plan.free_km} KM</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card Footer Actions */}
        <div className="pt-3 border-t border-slate-100 d-flex align-items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(car)}
            className="modern-card-btn flex-grow-1 d-flex align-items-center justify-content-center gap-1.5 text-xs text-decoration-none h-9 rounded-xl font-bold border-0 cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" />
            <span>Edit Vehicle</span>
          </button>

          <button
            type="button"
            onClick={() => onPublishToHub(car)}
            className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-[#090e1a] hover:border-[#c59b27] hover:bg-[#fffdf7] d-flex align-items-center justify-content-center transition-all cursor-pointer"
            title="Deploy instance to another regional hub"
            aria-label="Deploy to another regional hub"
          >
            <Layers className="w-3.5 h-3.5 text-[#8d6910]" />
          </button>

          <a
            href={`/cars/${car.slug || car.id}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Preview on public live website"
            aria-label="Preview on live website"
            className="h-9 px-2.5 rounded-xl border border-amber-200 bg-amber-50/70 text-[#8d6910] hover:bg-amber-100 d-flex align-items-center justify-content-center transition-all text-decoration-none"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={() => onDelete(car.id, car.name)}
            aria-label={`Delete ${car.name}`}
            title={`Remove ${car.name}`}
            className="h-9 px-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white d-flex align-items-center justify-content-center transition-all cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FleetManager({
  initialCars,
  categories,
  locations,
  defaultChauffeurRate = 1500,
}: FleetManagerProps) {
  const [cars, setCars] = useState<CarData[]>(initialCars);
  const [fleetPage, setFleetPage] = useState(1);
  const FLEET_PAGE_SIZE = 12;
  const [categoriesState, setCategoriesState] = useState<Category[]>(categories);
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catSortOrder, setCatSortOrder] = useState("0");
  const [catIsActive, setCatIsActive] = useState(true);
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCar, setEditingCar] = useState<CarData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "available" | "inactive">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Hydrate ?location=<id> deep-link from Rental Hubs
  useEffect(() => {
    if (typeof window === "undefined") return;
    const locParam = new URLSearchParams(window.location.search).get("location")?.trim();
    if (locParam && locations.some((l) => String(l.id) === locParam)) {
      setSelectedLocationFilter(locParam);
    }
  }, [locations]);

  // Multi-Hub Publishing / Cloning State
  const [isCloneModalOpen, setIsCloneModalOpen] = useState(false);
  const [cloningCar, setCloningCar] = useState<CarData | null>(null);
  const [targetHubId, setTargetHubId] = useState<number>(locations[0]?.id || 1);
  const [targetFleetCount, setTargetFleetCount] = useState<string>("1");
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [formFleetCount, setFormFleetCount] = useState("1");

  // Form State
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formCategoryId, setFormCategoryId] = useState<number>(categories[0]?.id || 1);
  const [formLocationId, setFormLocationId] = useState<number>(locations[0]?.id || 1);
  const [formPricePerDay, setFormPricePerDay] = useState("2500");
  const [formSecurityDeposit, setFormSecurityDeposit] = useState("5000");
  const [formTransmission, setFormTransmission] = useState("Automatic");
  const [formSeats, setFormSeats] = useState("5");
  const [formFuelType, setFormFuelType] = useState("Petrol");
  const [formEngineHp, setFormEngineHp] = useState("1498");
  const [formModelYear, setFormModelYear] = useState("");
  const [formImage, setFormImage] = useState("/assets/img/cars/1.jpg");
  const [formBadge, setFormBadge] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formIsAvailable, setFormIsAvailable] = useState(true);
  const [formRentalMode, setFormRentalMode] = useState<"self_drive" | "chauffeur" | "both">("both");
  const [formChauffeurRate, setFormChauffeurRate] = useState("");

  // KM Plans State
  const [plan300Price, setPlan300Price] = useState("2500");
  const [plan450Price, setPlan450Price] = useState("3000");
  const [plan600Price, setPlan600Price] = useState("3750");
  const [planMonthlyPrice, setPlanMonthlyPrice] = useState("40000");
  const [plan300ExtraKm, setPlan300ExtraKm] = useState("7");
  const [plan450ExtraKm, setPlan450ExtraKm] = useState("7");
  const [plan600ExtraKm, setPlan600ExtraKm] = useState("7");
  const [planMonthlyExtraKm, setPlanMonthlyExtraKm] = useState("7");

  const openAddModal = () => {
    setEditingCar(null);
    setFormName("");
    setFormSlug("");
    setFormBrand("");
    setFormCategoryId(categoriesState[0]?.id || 1);
    setFormLocationId(locations[0]?.id || 1);
    setFormPricePerDay("2500");
    setFormSecurityDeposit("5000");
    setFormTransmission("Automatic");
    setFormSeats("5");
    setFormFuelType("Petrol");
    setFormEngineHp("1498");
    setFormModelYear("");
    setFormImage("/assets/img/cars/1.jpg");
    setFormBadge("");
    setFormDescription("");
    setFormIsAvailable(true);
    setFormFleetCount("1");
    setFormRentalMode("both");
    setFormChauffeurRate("");

    setPlan300Price("2500");
    setPlan450Price("3000");
    setPlan600Price("3750");
    setPlanMonthlyPrice("40000");
    setPlan300ExtraKm("7");
    setPlan450ExtraKm("7");
    setPlan600ExtraKm("7");
    setPlanMonthlyExtraKm("7");

    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const openEditModal = (car: CarData) => {
    setEditingCar(car);
    setFormName(car.name);
    setFormSlug(car.slug);
    setFormBrand(car.brand);
    setFormCategoryId(car.category_id);
    setFormLocationId(car.location_id || locations[0]?.id || 1);
    setFormPricePerDay(String(car.price_per_day));
    setFormSecurityDeposit(String(car.security_deposit || 5000));
    setFormTransmission(car.transmission);
    setFormSeats(String(car.seats));
    setFormFuelType(car.fuel_type);
    setFormEngineHp(String(car.engine_hp || 1498));
    setFormModelYear(car.model_year || "");
    setFormImage(car.primary_image);
    setFormBadge(car.badge || "");
    setFormDescription(car.description || "");
    setFormIsAvailable(car.is_available);
    setFormFleetCount(String(car.fleet_count || 1));
    setFormRentalMode(
      car.rental_mode === "self_drive" || car.rental_mode === "chauffeur" ? car.rental_mode : "both"
    );
    setFormChauffeurRate(
      car.chauffeur_rate_per_day != null ? String(car.chauffeur_rate_per_day) : ""
    );

    // Populate plans from existing car
    const p300 = car.rental_plans?.find((p) => p.free_km === 300);
    const p450 = car.rental_plans?.find((p) => p.free_km === 450);
    const p600 = car.rental_plans?.find((p) => p.free_km === 600);
    const pMonthly = car.rental_plans?.find((p) => p.free_km === 5000);

    const resolvedBasePrice = String(p300?.price || car.price_per_day || "2500");
    setFormPricePerDay(resolvedBasePrice);
    setPlan300Price(resolvedBasePrice);
    setPlan450Price(String(p450?.price || Math.round(Number(car.price_per_day) * 1.2) || "3000"));
    setPlan600Price(String(p600?.price || Math.round(Number(car.price_per_day) * 1.5) || "3750"));
    setPlanMonthlyPrice(String(pMonthly?.price || "40000"));
    const fallbackExtra = p300?.extra_km_rate ?? 7;
    setPlan300ExtraKm(String(p300?.extra_km_rate ?? fallbackExtra));
    setPlan450ExtraKm(String(p450?.extra_km_rate ?? fallbackExtra));
    setPlan600ExtraKm(String(p600?.extra_km_rate ?? fallbackExtra));
    setPlanMonthlyExtraKm(String(pMonthly?.extra_km_rate ?? fallbackExtra));

    setErrorMessage(null);
    setIsModalOpen(true);
  };

  // Auto-generate slug from name + location
  const handleNameChange = (name: string) => {
    setFormName(name);
    if (!editingCar) {
      const loc = locations.find((l) => l.id === formLocationId);
      const locSlug = loc ? `-${loc.slug}` : "";
      const baseSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
      setFormSlug(`${baseSlug}${locSlug}`);
    }
  };

  const sanitizeNumericInput = (raw: string) => raw.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");

  const handleBasePriceChange = (priceStr: string) => {
    const cleaned = sanitizeNumericInput(priceStr);
    setFormPricePerDay(cleaned);
    setPlan300Price(cleaned);
    if (!editingCar) {
      const p = parseFloat(cleaned);
      if (Number.isFinite(p) && p > 0) {
        setPlan450Price(String(Math.round(p * 1.2)));
        setPlan600Price(String(Math.round(p * 1.5)));
        setPlanMonthlyPrice(String(Math.round(p * 16)));
      }
    }
  };

  const sanitizeExtraKmInput = sanitizeNumericInput;

  const handleBaseExtraKmChange = (raw: string) => {
    const cleaned = sanitizeExtraKmInput(raw);
    setPlan300ExtraKm(cleaned);
    if (!editingCar) {
      setPlan450ExtraKm(cleaned);
      setPlan600ExtraKm(cleaned);
      setPlanMonthlyExtraKm(cleaned);
    }
  };

  const applyExtraKmToAll = () => {
    const val = plan300ExtraKm.trim() === "" ? "7" : plan300ExtraKm;
    setPlan300ExtraKm(val);
    setPlan450ExtraKm(val);
    setPlan600ExtraKm(val);
    setPlanMonthlyExtraKm(val);
  };

  const parseExtraKmValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return 7;
    const parsed = parseFloat(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 7;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const p300Num = parseFloat(plan300Price);
    const p450Num = parseFloat(plan450Price);
    const p600Num = parseFloat(plan600Price);
    const pMonthlyNum = parseFloat(planMonthlyPrice);
    if (
      !Number.isFinite(p300Num) || p300Num <= 0 ||
      !Number.isFinite(p450Num) || p450Num <= 0 ||
      !Number.isFinite(p600Num) || p600Num <= 0 ||
      !Number.isFinite(pMonthlyNum) || pMonthlyNum <= 0
    ) {
      setErrorMessage("Please enter valid package prices greater than ₹0 for all 4 tiers.");
      setIsSubmitting(false);
      return;
    }

    const deposit = parseFloat(formSecurityDeposit) || 5000;

    const payload = {
      name: formName.trim(),
      slug: formSlug.trim(),
      brand: formBrand.trim(),
      category_id: formCategoryId,
      location_id: formLocationId,
      price_per_day: p300Num,
      security_deposit: deposit,
      transmission: formTransmission,
      seats: Math.max(1, parseInt(formSeats, 10) || 5),
      fuel_type: formFuelType,
      engine_hp: parseInt(formEngineHp, 10) || 1498,
      model_year: formModelYear.trim() || null,
      primary_image: formImage.trim(),
      badge: formBadge.trim() || null,
      description: formDescription.trim() || null,
      is_available: formIsAvailable,
      fleet_count: parseInt(formFleetCount, 10) || 1,
      rental_mode: formRentalMode,
      chauffeur_rate_per_day:
        formRentalMode === "self_drive"
          ? null
          : formChauffeurRate.trim() !== ""
          ? Math.max(0, parseFloat(formChauffeurRate) || 0)
          : null,
      rental_plans: [
        {
          name: "300 km Package",
          plan_type: "km_package",
          free_km: 300,
          price: parseFloat(plan300Price),
          extra_km_rate: parseExtraKmValue(plan300ExtraKm),
          security_deposit: deposit,
          duration_days: 1,
        },
        {
          name: "450 km Package",
          plan_type: "km_package",
          free_km: 450,
          price: parseFloat(plan450Price),
          extra_km_rate: parseExtraKmValue(plan450ExtraKm),
          security_deposit: deposit,
          duration_days: 1,
        },
        {
          name: "600 km Package",
          plan_type: "km_package",
          free_km: 600,
          price: parseFloat(plan600Price),
          extra_km_rate: parseExtraKmValue(plan600ExtraKm),
          security_deposit: deposit,
          duration_days: 1,
        },
        {
          name: "Monthly (5,000 km)",
          plan_type: "monthly",
          free_km: 5000,
          price: parseFloat(planMonthlyPrice),
          extra_km_rate: parseExtraKmValue(planMonthlyExtraKm),
          security_deposit: deposit,
          duration_days: 30,
        },
      ],
    };

    try {
      const url = editingCar
        ? `/api/v1/admin/cars/${editingCar.id}`
        : "/api/v1/admin/cars";
      const method = editingCar ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        setErrorMessage(json.error || "Failed to save vehicle.");
        setIsSubmitting(false);
        return;
      }

      // Refresh list
      const updatedRes = await fetch("/api/v1/admin/cars?limit=100");
      const updatedData = await updatedRes.json();
      const freshCars = Array.isArray(updatedData.data)
        ? updatedData.data
        : updatedData.data?.cars;
      if (updatedData.success && Array.isArray(freshCars)) {
        setCars(freshCars);
      }

      setIsModalOpen(false);
      setIsSubmitting(false);
    } catch (err: any) {
      setErrorMessage(err.message || "Network error occurred.");
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (carId: number, carName: string) => {
    if (!confirm(`Are you sure you want to remove '${carName}' from the active fleet?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/v1/admin/cars/${carId}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        setCars((prev) => prev.filter((c) => c.id !== carId));
      } else {
        alert(json.error || "Failed to delete vehicle.");
      }
    } catch (err: any) {
      alert(err.message || "Network error.");
    }
  };

    const handlePublishToHubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloningCar) return;

    setIsCloning(true);
    setCloneError(null);

    try {
      const targetLoc = locations.find((l) => l.id === targetHubId);
      const locSlug = targetLoc?.slug || `hub-${targetHubId}`;
      const baseSlug = cloningCar.slug.replace(/-(delhi-ncr|delhi|gurgaon|lucknow|noida|airport)$/i, "");
      const newSlug = `${baseSlug}-${locSlug}`;

      const payload = {
        name: cloningCar.name,
        slug: newSlug,
        brand: cloningCar.brand,
        category_id: cloningCar.category_id,
        location_id: targetHubId,
        fleet_count: parseInt(targetFleetCount, 10) || 1,
        price_per_day: cloningCar.price_per_day,
        security_deposit: cloningCar.security_deposit || 5000,
        transmission: cloningCar.transmission,
        seats: cloningCar.seats,
        fuel_type: cloningCar.fuel_type,
        engine_hp: cloningCar.engine_hp || 1498,
        model_year: cloningCar.model_year || null,
        primary_image: cloningCar.primary_image,
        badge: cloningCar.badge || null,
        description: cloningCar.description || null,
        is_available: true,
        rental_mode: cloningCar.rental_mode || "both",
        chauffeur_rate_per_day: cloningCar.chauffeur_rate_per_day ?? null,
        rental_plans: cloningCar.rental_plans && cloningCar.rental_plans.length > 0 ? cloningCar.rental_plans : undefined,
      };

      const res = await fetch("/api/v1/admin/cars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to publish vehicle to target hub.");
      }

      // Refresh fleet
      const updatedRes = await fetch("/api/v1/admin/cars?limit=100");
      const updatedData = await updatedRes.json();
      const freshCars = Array.isArray(updatedData.data)
        ? updatedData.data
        : updatedData.data?.cars;
      if (updatedData.success && Array.isArray(freshCars)) {
        setCars(freshCars);
      }

      setIsCloneModalOpen(false);
      setCloningCar(null);
    } catch (err: any) {
      setCloneError(err.message || "Network error.");
    } finally {
      setIsCloning(false);
    }
  };

  // Real-time Fleet Telemetry Stats (Matching Dashboard KPI cards)
  const totalFleetUnits = cars.reduce((acc, c) => acc + (c.fleet_count || 1), 0);
  const availableCars = cars.filter((c) => c.is_available).length;
  const activeHubs = locations.length;
  const avgDailyRate = cars.length > 0
    ? Math.round(cars.reduce((acc, c) => acc + (Number(c.price_per_day) || 2500), 0) / cars.length)
    : 2500;

  const filteredCars = cars.filter((c) => {
    if (selectedLocationFilter !== "all" && c.location_id !== parseInt(selectedLocationFilter, 10)) {
      return false;
    }
    if (statusFilter === "available" && !c.is_available) return false;
    if (statusFilter === "inactive" && c.is_available) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = c.name?.toLowerCase().includes(q);
    const brandMatch = c.brand?.toLowerCase().includes(q);
    const catMatch = c.category?.name?.toLowerCase().includes(q);
    const fuelMatch = c.fuel_type?.toLowerCase().includes(q);
    const cityMatch = c.location?.city?.toLowerCase().includes(q);
    const badgeMatch = c.badge?.toLowerCase().includes(q);
    return Boolean(nameMatch || brandMatch || catMatch || fuelMatch || cityMatch || badgeMatch);
  });

  useEffect(() => {
    setFleetPage(1);
  }, [selectedLocationFilter, statusFilter, searchQuery]);

  const fleetTotalPages = Math.max(1, Math.ceil(filteredCars.length / FLEET_PAGE_SIZE));
  const safeFleetPage = Math.min(fleetPage, fleetTotalPages);
  const paginatedCars = filteredCars.slice(
    (safeFleetPage - 1) * FLEET_PAGE_SIZE,
    safeFleetPage * FLEET_PAGE_SIZE
  );

    const resetCategoryForm = () => {
      setEditingCat(null);
      setCatName("");
      setCatSlug("");
      setCatSortOrder(String(categoriesState.length + 1));
      setCatIsActive(true);
      setCatError(null);
    };

    const openCategoriesModal = () => {
      resetCategoryForm();
      setIsCatModalOpen(true);
    };

    const startEditCategory = (cat: Category) => {
      setEditingCat(cat);
      setCatName(cat.name);
      setCatSlug(cat.slug);
      setCatSortOrder(String(cat.sort_order ?? 0));
      setCatIsActive(cat.is_active !== false);
      setCatError(null);
    };

    const refreshCategories = async () => {
      const res = await fetch("/api/v1/admin/categories");
      const json = await res.json();
      if (json?.success && Array.isArray(json.data?.categories)) {
        setCategoriesState(json.data.categories);
      }
    };

    const handleSaveCategory = async (e: React.FormEvent) => {
      e.preventDefault();
      setCatSaving(true);
      setCatError(null);
      try {
        const url = editingCat
          ? `/api/v1/admin/categories/${editingCat.id}`
          : "/api/v1/admin/categories";
        const method = editingCat ? "PUT" : "POST";
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: catName.trim(),
            slug: catSlug.trim() || undefined,
            sort_order: parseInt(catSortOrder, 10) || 0,
            is_active: catIsActive,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to save category.");
        }
        await refreshCategories();
        if (editingCat) {
          setCars((prev) =>
            prev.map((c) =>
              c.category_id === editingCat.id
                ? {
                    ...c,
                    category: {
                      id: editingCat.id,
                      name: json.data.name,
                      slug: json.data.slug,
                    },
                  }
                : c
            )
          );
        }
        resetCategoryForm();
      } catch (err: any) {
        setCatError(err.message || "Error saving category.");
      } finally {
        setCatSaving(false);
      }
    };

    const handleToggleCategoryActive = async (cat: Category) => {
      setCatError(null);
      try {
        const res = await fetch(`/api/v1/admin/categories/${cat.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: !(cat.is_active !== false) }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to toggle category status.");
        }
        await refreshCategories();
      } catch (err: any) {
        setCatError(err.message || "Failed to update category.");
      }
    };

    const handleDeleteCategory = async (cat: Category) => {
      if (!confirm(`Delete fleet category "${cat.name}"?`)) return;
      setCatError(null);
      try {
        const res = await fetch(`/api/v1/admin/categories/${cat.id}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to delete category.");
        }
        if (editingCat?.id === cat.id) resetCategoryForm();
        await refreshCategories();
      } catch (err: any) {
        setCatError(err.message || "Failed to delete category.");
      }
    };

  return (
    <PageContainer>
      {/* Canonical Page Header */}
      <PageHeader
        eyebrow="Fleet Operations"
        title="Fleet Inventory & Hubs"
        description="Configure multi-city luxury inventory, KM rental tiers, and vehicle availability."
        icon={<CarIcon className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="secondary"
              size="md"
              icon={<Tag className="w-4 h-4 text-[#c59b27]" />}
              onClick={openCategoriesModal}
            >
              Manage Categories ({categoriesState.length})
            </AdminButton>
            <AdminButton
              variant="primary"
              size="md"
              icon={<Plus className="w-4 h-4" />}
              onClick={openAddModal}
            >
              Add Luxury Vehicle
            </AdminButton>
          </div>
        }
      />

      {/* ── KPI Metric Strip (Matching Dashboard Theme) ──────────────── */}
      <div className="dash-kpi-grid mb-5">
        <div className="dash-kpi-card kpi-card-gold">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-gold">
              <CarIcon className="w-5 h-5" />
            </div>
            <TrendArrowBadge value={`${cars.length} Models`} period="active" pastelTheme="peach" />
          </div>
          <div className="dash-kpi-label">Active Fleet Models</div>
          <div className="dash-kpi-value">{totalFleetUnits} Units</div>
          <div className="dash-kpi-sub">Across all regional operational hubs</div>
        </div>

        <div className="dash-kpi-card kpi-card-emerald">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-emerald">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <TrendArrowBadge value={`${Math.round((availableCars / (cars.length || 1)) * 100)}%`} period="ready" pastelTheme="mint" />
          </div>
          <div className="dash-kpi-label">Available for Booking</div>
          <div className="dash-kpi-value">{availableCars} Vehicles</div>
          <div className="dash-kpi-sub">Instant reservation ready on live catalog</div>
        </div>

        <div className="dash-kpi-card kpi-card-sky">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-sky">
              <MapPin className="w-5 h-5" />
            </div>
            <TrendArrowBadge value="Multi-Hub" period="active" pastelTheme="sky" />
          </div>
          <div className="dash-kpi-label">Operational Hubs</div>
          <div className="dash-kpi-value">{activeHubs} Cities</div>
          <div className="dash-kpi-sub">{locations.map((l) => l.city).join(" & ")} networks</div>
        </div>

        <div className="dash-kpi-card kpi-card-amber">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-amber">
              <Sparkles className="w-5 h-5" />
            </div>
            <TrendArrowBadge value="Base Tier" period="avg" pastelTheme="peach" />
          </div>
          <div className="dash-kpi-label">Average Daily Rental</div>
          <div className="dash-kpi-value">₹{avgDailyRate.toLocaleString("en-IN")}</div>
          <div className="dash-kpi-sub">Starting daily plan benchmark</div>
        </div>
      </div>

      {/* ── Compact Filter & Search Toolbar ─────────────────────────── */}
      <div className="admin-filter-shell mb-5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Compact Hub Pills */}
          <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter fleet by hub">
            <button
              type="button"
              role="tab"
              aria-selected={selectedLocationFilter === "all"}
              onClick={() => setSelectedLocationFilter("all")}
              className={`admin-pill-btn ${selectedLocationFilter === "all" ? "active" : ""}`}
            >
              <span>All Hubs</span>
              <span className="admin-pill-count">{cars.length}</span>
            </button>
            {locations.map((loc) => {
              const count = cars.filter((c) => c.location_id === loc.id).length;
              const isSelected = selectedLocationFilter === String(loc.id);
              const shortCity =
                (loc.city || loc.name || "")
                  .replace(/^Self Drive Car Rental in /i, "")
                  .trim() || loc.city;
              return (
                <button
                  key={loc.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedLocationFilter(String(loc.id))}
                  title={loc.city}
                  className={`admin-pill-btn ${isSelected ? "active" : ""}`}
                >
                  <MapPin className={`w-3 h-3 shrink-0 ${isSelected ? "text-[#f7d58b]" : "text-[#c59b27]"}`} />
                  <span>{shortCity}</span>
                  <span className="admin-pill-count">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Status Quick Toggle */}
          <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter fleet by availability">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
              className={`admin-pill-btn ${statusFilter === "all" ? "active" : ""}`}
            >
              All Status
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "available"}
              onClick={() => setStatusFilter("available")}
              className={`admin-pill-btn ${statusFilter === "available" ? "active" : ""}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Available</span>
              <span className="admin-pill-count">{availableCars}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "inactive"}
              onClick={() => setStatusFilter("inactive")}
              className={`admin-pill-btn ${statusFilter === "inactive" ? "active" : ""}`}
            >
              <span>Inactive</span>
              <span className="admin-pill-count">{cars.length - availableCars}</span>
            </button>
          </div>
        </div>

        {/* Right side: Compact Search Bar */}
        <div className="relative w-full xl:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="admin-search-fleet"
            name="admin-search-fleet"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search model, brand, hub..."
            aria-label="Search fleet by model, brand, or hub"
            className="w-full h-9 pl-8 pr-8 text-xs font-medium rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:ring-2 focus:ring-[#c59b27]/20 outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {searchQuery && (
        <div className="text-xs text-slate-500 font-medium px-1 flex items-center justify-between py-1 mb-2">
          <span>Showing <strong>{filteredCars.length}</strong> of <strong>{cars.length}</strong> vehicles matching &ldquo;{searchQuery}&rdquo;</span>
          <button
            onClick={() => setSearchQuery("")}
            className="text-[#c59b27] hover:underline font-bold cursor-pointer"
          >
            Reset Search
          </button>
        </div>
      )}

      {/* Grid of Cars or Canonical Empty State */}
      {filteredCars.length === 0 ? (
        <AdminEmptyState
          icon={<CarIcon className="w-8 h-8 text-[#c59b27]" />}
          title={searchQuery ? "No Vehicles Match Your Search" : "No Vehicles Found in this Hub"}
          description={
            searchQuery
              ? `No vehicles found matching "${searchQuery}". Try searching by another model, brand, or location.`
              : "There are currently no luxury vehicles allocated to this operational hub."
          }
          action={
            searchQuery ? (
              <AdminButton
                variant="secondary"
                size="sm"
                onClick={() => setSearchQuery("")}
              >
                Reset Search
              </AdminButton>
            ) : (
              <AdminButton
                variant="primary"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={openAddModal}
              >
                Add Vehicle to Hub
              </AdminButton>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {paginatedCars.map((car, cIdx) => (
              <div key={car.id} className="h-full">
                <FleetCarCard
                  car={car}
                  serialNumber={(safeFleetPage - 1) * FLEET_PAGE_SIZE + cIdx + 1}
                  onEdit={openEditModal}
                  onDelete={handleDelete}
                  onPublishToHub={(c) => {
                    setCloningCar(c);
                    const otherLoc = locations.find((l) => l.id !== c.location_id) || locations[0];
                    setTargetHubId(otherLoc?.id || 1);
                    setTargetFleetCount("1");
                    setCloneError(null);
                    setIsCloneModalOpen(true);
                  }}
                />
              </div>
            ))}
          </div>

          <AdminPagination
            currentPage={safeFleetPage}
            totalItems={filteredCars.length}
            pageSize={FLEET_PAGE_SIZE}
            onPageChange={setFleetPage}
            itemLabel="vehicles"
          />
        </>
      )}

      {/* Add/Edit Luxury Vehicle Modal */}
      <AdminModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCar ? `Edit ${editingCar.name}` : "Add New Luxury Vehicle"}
        subtitle="Configure vehicle specifications, operational hub placement, and KM pricing tiers."
        size="xl"
        footer={
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50/80 border border-emerald-200/80 text-emerald-800 text-[11px] font-bold shadow-2xs w-fit">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>Catalog changes synchronize automatically to web &amp; mobile views</span>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 font-bold text-xs shadow-2xs transition-all duration-150 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="fleet-vehicle-form"
                disabled={isSubmitting}
                className="h-9 px-5 rounded-xl bg-gradient-to-r from-[#c59b27] via-[#d4af37] to-[#c59b27] hover:brightness-105 active:scale-[0.99] text-[#090e1a] font-extrabold text-xs shadow-md shadow-amber-500/25 flex items-center gap-2 cursor-pointer transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-[#090e1a]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#090e1a]" />
                )}
                <span>{editingCar ? "Save Changes" : "Create Vehicle & KM Plans"}</span>
              </button>
            </div>
          </div>
        }
      >
        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5 mb-4">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span className="font-semibold">{errorMessage}</span>
          </div>
        )}

        <form id="fleet-vehicle-form" onSubmit={handleSubmit} className="space-y-3">
          {/* SECTION 1: Identity & Categorization */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/40 hover:shadow-xs transition-all duration-200 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#1c274c] to-[#253360] text-[#f7d58b] flex items-center justify-center text-[11px] font-black shadow-2xs shrink-0 ring-1 ring-[#c59b27]/30">
                  01
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c]">
                      Vehicle Identity &amp; Placement
                    </h4>
                    <span className="text-[9.5px] font-bold text-slate-500 bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded">
                      Essential
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-medium">
                    Model designation, manufacturer brand, public slug, and hub assignment.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <AdminInput
                label="Car Model Name"
                required
                icon={<CarIcon className="w-3.5 h-3.5 text-[#c59b27]" />}
                value={formName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Toyota Fortuner 4x4"
              />
              <AdminInput
                label="Brand / Manufacturer"
                required
                icon={<Tag className="w-3.5 h-3.5 text-indigo-500" />}
                value={formBrand}
                onChange={(e) => setFormBrand(e.target.value)}
                placeholder="e.g. Toyota"
              />
              <AdminInput
                label="Public URL Slug"
                required
                icon={<Globe className="w-3.5 h-3.5 text-slate-400" />}
                value={formSlug}
                onChange={(e) => setFormSlug(e.target.value)}
                placeholder="e.g. toyota-fortuner-delhi"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <AdminSelect
                label="Fleet Category"
                required
                value={formCategoryId}
                onChange={(e) => setFormCategoryId(parseInt(e.target.value, 10))}
              >
                {categoriesState
                  .filter((cat) => cat.is_active !== false || cat.id === formCategoryId)
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}{cat.is_active === false ? " (Hidden)" : ""}
                    </option>
                  ))}
              </AdminSelect>

              <AdminSelect
                label="Assigned Location Hub"
                required
                value={formLocationId}
                onChange={(e) => setFormLocationId(parseInt(e.target.value, 10))}
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.city})
                  </option>
                ))}
              </AdminSelect>

              <AdminInput
                label="Total Fleet Units (Quantity)"
                type="number"
                min="1"
                max="50"
                required
                icon={<Layers className="w-3.5 h-3.5 text-[#c59b27]" />}
                value={formFleetCount}
                onChange={(e) => setFormFleetCount(e.target.value)}
                placeholder="1"
              />
            </div>
          </div>

          {/* SECTION 2: Technical Specifications */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/40 hover:shadow-xs transition-all duration-200 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#1c274c] to-[#253360] text-[#f7d58b] flex items-center justify-center text-[11px] font-black shadow-2xs shrink-0 ring-1 ring-[#c59b27]/30">
                  02
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c]">
                      Engineering &amp; Drivetrain Specifications
                    </h4>
                    <span className="text-[9.5px] font-bold text-slate-500 bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded">
                      Hardware
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-medium">
                    Seating capacity, transmission gearbox, fuel dynamics, and engine capacity.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <AdminInput
                label="Seating Capacity"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                required
                placeholder="5"
                icon={<Users className="w-3.5 h-3.5 text-indigo-500" />}
                suffixAddon="Seats"
                value={formSeats}
                onChange={(e) => setFormSeats(e.target.value.replace(/[^0-9]/g, ""))}
              />

              <AdminSelect
                label="Transmission"
                value={formTransmission}
                onChange={(e) => setFormTransmission(e.target.value)}
              >
                <option value="Automatic">Automatic</option>
                <option value="Manual">Manual</option>
              </AdminSelect>

              <AdminSelect
                label="Fuel Type"
                value={formFuelType}
                onChange={(e) => setFormFuelType(e.target.value)}
              >
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
                <option value="Electric">Electric</option>
                <option value="Hybrid">Hybrid</option>
              </AdminSelect>

              <AdminInput
                label="Engine Capacity"
                type="number"
                icon={<Zap className="w-3.5 h-3.5 text-amber-500" />}
                suffixAddon="CC"
                value={formEngineHp}
                onChange={(e) => setFormEngineHp(e.target.value)}
              />

              <div className="sm:col-span-2 lg:col-span-2">
                <AdminInput
                  label="Car Model / Year Label (Optional)"
                  type="text"
                  maxLength={50}
                  icon={<Calendar className="w-3.5 h-3.5 text-[#c59b27]" />}
                  placeholder="e.g. 2025, 2025 Model, or Alpha AT"
                  helperText="Displayed beside Seats on public fleet cards."
                  value={formModelYear}
                  onChange={(e) => setFormModelYear(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: Visual Showcase & Fleet Availability with Live Card Preview */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/40 hover:shadow-xs transition-all duration-200 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#1c274c] to-[#253360] text-[#f7d58b] flex items-center justify-center text-[11px] font-black shadow-2xs shrink-0 ring-1 ring-[#c59b27]/30">
                  03
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c]">
                      Visual Identity &amp; Fleet Status
                    </h4>
                    <span className="text-[9.5px] font-bold text-amber-700 bg-amber-50 border border-amber-200/60 px-1.5 py-0.5 rounded">
                      Showcase
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-medium">
                    Exterior photography showcase, promotional ribbons, and live preview.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-3.5 items-stretch">
              {/* Controls (7 cols) */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-2.5">
                <AdminImageUpload
                  label="Primary Vehicle Image"
                  required
                  value={formImage}
                  onChange={(url) => setFormImage(url)}
                  folder="cars"
                  helperText="Upload vehicle photo or click 'Enter Image URL' for custom link. Auto-displays in preview."
                />

                <AdminInput
                  label="Optional Vehicle Tag (shown on card)"
                  icon={<Award className="w-3.5 h-3.5 text-[#c59b27]" />}
                  value={formBadge}
                  onChange={(e) => setFormBadge(e.target.value)}
                  placeholder="Leave empty for no tag on website (e.g. Flagship 4x4)"
                  helperText="Optional tag displayed in upper corner on website cards only when filled."
                />

                {/* Status Toggle Card */}
                <div
                  className={`p-2.5 sm:p-3 rounded-xl border transition-all duration-200 flex items-center justify-between shadow-2xs ${
                    formIsAvailable
                      ? "bg-gradient-to-r from-emerald-50/70 via-white to-white border-emerald-200/90"
                      : "bg-slate-50/80 border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                        formIsAvailable
                          ? "bg-emerald-100 text-emerald-700 border-emerald-300"
                          : "bg-slate-200 text-slate-600 border-slate-300"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#1c274c]">
                          {formIsAvailable ? "Active in Fleet (Publicly Bookable)" : "Inactive / Maintenance (Hidden)"}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            formIsAvailable ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {formIsAvailable ? "Live Online" : "Hidden"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {formIsAvailable
                          ? "Vehicle is publicly visible and accepting customer booking dates."
                          : "Vehicle will not accept customer bookings."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={formIsAvailable}
                    aria-label="Toggle fleet vehicle active status"
                    onClick={() => setFormIsAvailable(!formIsAvailable)}
                    className={`relative inline-flex h-5.5 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#c59b27]/30 ${
                      formIsAvailable ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        formIsAvailable ? "translate-x-5.5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Live Catalog Card Preview (5 cols) */}
              <div className="lg:col-span-5 bg-gradient-to-b from-slate-50 via-white to-white border border-slate-200/90 rounded-xl p-2.5 sm:p-3 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 px-0.5">
                  <span className="flex items-center gap-1 text-slate-700">
                    <Sparkles className="w-3 h-3 text-[#c59b27]" />
                    Live Catalog Preview
                  </span>
                  <span className="text-[9px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200/60">
                    Live Mirror
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col flex-1">
                  {/* Image with Vignette */}
                  <div className="h-32 w-full overflow-hidden bg-slate-950 relative">
                    <img
                      src={formImage || "/assets/img/cars/1.jpg"}
                      alt={formName ? `${formName} Preview` : "Vehicle Image Preview"}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/assets/img/cars/1.jpg";
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-black/30 pointer-events-none" />

                    {/* Floating Badges */}
                    <div className="absolute top-2 left-2 flex items-center gap-1 z-10">
                      <span className="backdrop-blur-md bg-white/95 text-slate-800 border border-slate-200/70 shadow-2xs rounded-full px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1">
                        <MapPin className="w-2.5 h-2.5 text-[#c59b27]" />
                        <span>{locations.find((l) => l.id === formLocationId)?.city || "Delhi"}</span>
                      </span>
                      <span className="backdrop-blur-md bg-white/95 text-slate-800 border border-slate-200/70 shadow-2xs rounded-full px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1">
                        <Layers className="w-2.5 h-2.5 text-[#c59b27]" />
                        <span>{formFleetCount || 1} Units</span>
                      </span>
                      {formBadge && (
                        <span className="backdrop-blur-md bg-gradient-to-r from-amber-500 to-amber-600 text-white font-extrabold text-[8.5px] uppercase tracking-wider rounded-full px-2 py-0.5 shadow-2xs border border-amber-300/40">
                          {formBadge}
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2 right-2 z-10">
                      <span
                        className={`backdrop-blur-md px-2 py-0.5 rounded-full text-[9px] font-bold shadow-2xs inline-flex items-center gap-1 ${
                          formIsAvailable
                            ? "bg-emerald-600 text-white border border-emerald-400/40"
                            : "bg-slate-900/85 text-slate-300 border border-white/20"
                        }`}
                      >
                        {formIsAvailable && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                        <span>{formIsAvailable ? "Available" : "Offline"}</span>
                      </span>
                    </div>

                    <div className="absolute bottom-1.5 left-2 right-2 z-10 flex items-center justify-between text-white pointer-events-none">
                      <span className="text-[9px] font-black uppercase tracking-widest text-[#f7d58b] drop-shadow-md">
                        {formBrand || "Brand"} &bull; {categoriesState.find((c) => c.id === formCategoryId)?.name || "Luxury"}
                      </span>
                      {formEngineHp ? (
                        <span className="backdrop-blur-md bg-black/60 text-white/90 border border-white/20 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold shadow-2xs">
                          {formEngineHp} CC
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-2.5 space-y-2">
                    <h4 className="font-heading text-sm font-black text-[#1c274c] truncate">
                      {formName || "Vehicle Model Name"}
                    </h4>

                    {/* Horizontal Specs Bar */}
                    <div className="bg-slate-50 border border-slate-200/90 rounded-lg px-2 py-1 flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-700">
                      <span className="flex items-center gap-1 font-semibold whitespace-nowrap">
                        <Users className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span>{formSeats} Seats</span>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="flex items-center gap-1 font-semibold whitespace-nowrap">
                        <Gauge className="w-3 h-3 text-amber-500 shrink-0" />
                        <span>{formTransmission}</span>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="flex items-center gap-1 font-semibold whitespace-nowrap">
                        <Fuel className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span>{formFuelType}</span>
                      </span>
                      {formModelYear.trim() && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="flex items-center gap-1 font-semibold whitespace-nowrap text-[#78550d]">
                            <Calendar className="w-3 h-3 text-[#c59b27] shrink-0" />
                            <span>{formModelYear.trim()}</span>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Price & Deposit Box */}
                    <div className="bg-gradient-to-br from-slate-50 via-white to-amber-50/30 rounded-lg p-2 border border-slate-200/90 flex items-center justify-between gap-1.5">
                      <div>
                        <span className="text-[8px] uppercase font-bold text-slate-400 tracking-wider block">
                          DAILY TIER (300 KM)
                        </span>
                        <div className="flex items-baseline gap-1 mt-0.5 whitespace-nowrap">
                          <span className="text-sm font-black text-[#1c274c] font-heading">
                            ₹{Number(plan300Price || 2500).toLocaleString("en-IN")}
                          </span>
                          <span className="text-[9px] text-slate-400 font-bold whitespace-nowrap">/ day</span>
                        </div>
                      </div>
                      <div className="text-right border-l border-slate-200/80 pl-2">
                        <span className="text-[8px] uppercase font-bold text-slate-400 tracking-wider block">
                          SECURITY DEPOSIT
                        </span>
                        <span className="text-[11px] font-black text-[#c59b27] font-heading block mt-0.5">
                          ₹{Number(formSecurityDeposit || 5000).toLocaleString("en-IN")}
                        </span>
                        <span className="text-[8px] font-bold text-emerald-600 inline-flex items-center gap-0.5 whitespace-nowrap">
                          <Check className="w-2 h-2" /> 100% Refundable
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4: KM Rental Packages & Security Deposit */}
          {/* SECTION 4: KM Rental Packages & Security Deposit */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/40 hover:shadow-xs transition-all duration-200 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#1c274c] to-[#253360] text-[#f7d58b] flex items-center justify-center text-[11px] font-black shadow-2xs shrink-0 ring-1 ring-[#c59b27]/30">
                  04
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c]">
                      KM Rental Packages &amp; Security Deposit
                    </h4>
                    <span className="text-[9.5px] font-bold text-slate-500 bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded">
                      Pricing Architecture
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-medium">
                    Set daily rental rates for 300km, 450km, 600km tiers and monthly plans.
                  </p>
                </div>
              </div>

              {/* Security Deposit Badge & Input */}
              <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-50/70 via-slate-50/90 to-slate-50/90 border border-emerald-200/90 rounded-xl px-2.5 py-1 shadow-2xs self-start sm:self-auto">
                <div className="text-left pr-1">
                  <span className="block text-[9px] uppercase font-black text-slate-700 tracking-wider">
                    Security Deposit
                  </span>
                  <span className="text-[8.5px] font-bold text-emerald-600 flex items-center gap-0.5">
                    <Check className="w-2.5 h-2.5" /> 100% Refundable
                  </span>
                </div>
                <div className="flex items-center h-8 w-28 rounded-lg border border-slate-400 hover:border-slate-500 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/25 shadow-2xs overflow-hidden">
                  <span className="h-full px-2.5 bg-slate-100 border-r border-slate-300 text-xs font-black text-[#c59b27] flex items-center justify-center shrink-0 select-none">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={formSecurityDeposit}
                    onChange={(e) => setFormSecurityDeposit(e.target.value)}
                    className="w-full h-full px-2 bg-transparent border-none outline-none text-xs font-black text-[#1c274c]"
                  />
                </div>
              </div>
            </div>

            {/* 4 Interactive Luxury Pricing Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Plan 1: 300 km (Base Tier) */}
              <div className="p-3 rounded-2xl border-2 border-[#c59b27] bg-gradient-to-b from-amber-50/70 via-white to-white shadow-xs space-y-2 ring-2 ring-[#c59b27]/15">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#c59b27]">
                    300 KM Package
                  </span>
                  <span className="text-[9px] font-black text-[#c59b27] bg-amber-100/90 border border-amber-300/90 px-2 py-0.5 rounded-full">
                    Base Plan
                  </span>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-400 hover:border-slate-500 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/25 shadow-2xs overflow-hidden">
                  <span className="h-full px-2.5 bg-amber-50 border-r border-slate-300 text-xs font-black text-[#c59b27] flex items-center justify-center shrink-0 select-none">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    aria-label="300 KM Base Plan Price"
                    value={plan300Price}
                    onChange={(e) => handleBasePriceChange(e.target.value)}
                    placeholder="2500"
                    className="w-full h-full px-2.5 bg-transparent border-none outline-none text-sm font-black text-[#1c274c]"
                  />
                </div>
                <div className="pt-1.5 border-t border-amber-200/60 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-semibold text-slate-600 shrink-0">Extra KM:</span>
                    <div className="flex items-center h-7 w-24 rounded-lg border border-amber-300 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/20 overflow-hidden">
                      <span className="h-full px-1.5 bg-amber-50 border-r border-amber-200 text-[10px] font-black text-[#8d6910] flex items-center justify-center shrink-0">
                        ₹
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="300 KM Package Extra KM Rate"
                        value={plan300ExtraKm}
                        onChange={(e) => handleBaseExtraKmChange(e.target.value)}
                        placeholder="7"
                        className="min-w-0 flex-1 h-full px-1.5 bg-transparent border-none outline-none text-[11px] font-black text-[#1c274c] text-right"
                      />
                      <span className="h-full px-1.5 bg-slate-50 border-l border-slate-200 text-[9.5px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                        /km
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={applyExtraKmToAll}
                      className="text-[9.5px] font-bold text-[#8d6910] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      Apply ₹{plan300ExtraKm || "7"}/km to all
                    </button>
                  </div>
                </div>
              </div>

              {/* Plan 2: 450 km */}
              <div className="p-3 rounded-2xl border border-slate-300 hover:border-[#c59b27]/60 bg-gradient-to-b from-slate-50/50 via-white to-white transition-all shadow-2xs hover:shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                    450 KM Package
                  </span>
                  <span className="text-[9px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                    1 Day
                  </span>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-400 hover:border-slate-500 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/25 shadow-2xs overflow-hidden">
                  <span className="h-full px-2.5 bg-slate-100 border-r border-slate-300 text-xs font-black text-[#c59b27] flex items-center justify-center shrink-0 select-none">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    aria-label="450 KM Package Price"
                    value={plan450Price}
                    onChange={(e) => setPlan450Price(sanitizeNumericInput(e.target.value))}
                    placeholder="3000"
                    className="w-full h-full px-2.5 bg-transparent border-none outline-none text-sm font-black text-[#1c274c]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] pt-1.5 border-t border-slate-100">
                  <span className="font-semibold text-slate-600 shrink-0">Extra KM:</span>
                  <div className="flex items-center h-7 w-24 rounded-lg border border-slate-300 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/20 overflow-hidden">
                    <span className="h-full px-1.5 bg-slate-50 border-r border-slate-200 text-[10px] font-black text-[#8d6910] flex items-center justify-center shrink-0">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="450 KM Package Extra KM Rate"
                      value={plan450ExtraKm}
                      onChange={(e) => setPlan450ExtraKm(sanitizeExtraKmInput(e.target.value))}
                      placeholder="7"
                      className="min-w-0 flex-1 h-full px-1.5 bg-transparent border-none outline-none text-[11px] font-black text-[#1c274c] text-right"
                    />
                    <span className="h-full px-1.5 bg-slate-50 border-l border-slate-200 text-[9.5px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                      /km
                    </span>
                  </div>
                </div>
              </div>

              {/* Plan 3: 600 km */}
              <div className="p-3 rounded-2xl border border-slate-300 hover:border-[#c59b27]/60 bg-gradient-to-b from-slate-50/50 via-white to-white transition-all shadow-2xs hover:shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                    600 KM Package
                  </span>
                  <span className="text-[9px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                    1 Day
                  </span>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-400 hover:border-slate-500 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/25 shadow-2xs overflow-hidden">
                  <span className="h-full px-2.5 bg-slate-100 border-r border-slate-300 text-xs font-black text-[#c59b27] flex items-center justify-center shrink-0 select-none">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    aria-label="600 KM Package Price"
                    value={plan600Price}
                    onChange={(e) => setPlan600Price(sanitizeNumericInput(e.target.value))}
                    placeholder="3750"
                    className="w-full h-full px-2.5 bg-transparent border-none outline-none text-sm font-black text-[#1c274c]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] pt-1.5 border-t border-slate-100">
                  <span className="font-semibold text-slate-600 shrink-0">Extra KM:</span>
                  <div className="flex items-center h-7 w-24 rounded-lg border border-slate-300 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/20 overflow-hidden">
                    <span className="h-full px-1.5 bg-slate-50 border-r border-slate-200 text-[10px] font-black text-[#8d6910] flex items-center justify-center shrink-0">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="600 KM Package Extra KM Rate"
                      value={plan600ExtraKm}
                      onChange={(e) => setPlan600ExtraKm(sanitizeExtraKmInput(e.target.value))}
                      placeholder="7"
                      className="min-w-0 flex-1 h-full px-1.5 bg-transparent border-none outline-none text-[11px] font-black text-[#1c274c] text-right"
                    />
                    <span className="h-full px-1.5 bg-slate-50 border-l border-slate-200 text-[9.5px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                      /km
                    </span>
                  </div>
                </div>
              </div>

              {/* Plan 4: Monthly 5,000 km */}
              <div className="p-3 rounded-2xl border border-[#e6cf8b] bg-gradient-to-b from-[#fdf8ea] via-white to-white hover:border-[#c59b27] transition-all shadow-2xs hover:shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#090e1a]">
                    Monthly (5,000 km)
                  </span>
                  <span className="text-[9px] font-extrabold text-[#78550d] bg-[#fdf5dd] border border-[#e6cf8b] px-2 py-0.5 rounded-full">
                    30 Days
                  </span>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-400 hover:border-slate-500 bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/20 shadow-2xs overflow-hidden">
                  <span className="h-full px-2.5 bg-[#fdf5dd] border-r border-slate-300 text-xs font-black text-[#8d6910] flex items-center justify-center shrink-0 select-none">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    aria-label="Monthly Package Price"
                    value={planMonthlyPrice}
                    onChange={(e) => setPlanMonthlyPrice(sanitizeNumericInput(e.target.value))}
                    placeholder="40000"
                    className="w-full h-full px-2.5 bg-transparent border-none outline-none text-sm font-black text-[#1c274c]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] pt-1.5 border-t border-[#ebd69b]/60">
                  <span className="font-semibold text-slate-600 shrink-0">Extra KM:</span>
                  <div className="flex items-center h-7 w-24 rounded-lg border border-[#e6cf8b] bg-white focus-within:border-[#c59b27] focus-within:ring-2 focus-within:ring-[#c59b27]/20 overflow-hidden">
                    <span className="h-full px-1.5 bg-[#fdf5dd] border-r border-[#e6cf8b] text-[10px] font-black text-[#8d6910] flex items-center justify-center shrink-0">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Monthly Package Extra KM Rate"
                      value={planMonthlyExtraKm}
                      onChange={(e) => setPlanMonthlyExtraKm(sanitizeExtraKmInput(e.target.value))}
                      placeholder="7"
                      className="min-w-0 flex-1 h-full px-1.5 bg-transparent border-none outline-none text-[11px] font-black text-[#1c274c] text-right"
                    />
                    <span className="h-full px-1.5 bg-slate-50 border-l border-slate-200 text-[9.5px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                      /km
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Rental Mode & Chauffeur Pricing Control */}
            <div className="mt-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/90 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-7 space-y-1.5">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-[#1c274c] block">
                  Rental Mode Policy *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { value: "self_drive", label: "Self-Drive Only", hint: "No driver add-on" },
                      { value: "chauffeur", label: "Chauffeur Only", hint: "Driver included" },
                      { value: "both", label: "Both Options", hint: "Customer chooses" },
                    ] as const
                  ).map((opt) => {
                    const active = formRentalMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormRentalMode(opt.value)}
                        className={`text-left px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? "bg-[#1c274c] text-[#f7d58b] border-[#1c274c] shadow-xs"
                            : "bg-white text-slate-700 border-slate-300 hover:border-[#c59b27]"
                        }`}
                      >
                        <span className="block text-[11px] font-extrabold leading-tight">{opt.label}</span>
                        <span
                          className={`block text-[9.5px] mt-0.5 ${
                            active ? "text-amber-100/80" : "text-slate-500"
                          }`}
                        >
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10.5px] font-black uppercase tracking-wider text-[#1c274c]">
                    Chauffeur Daily Rate Override
                  </label>
                  <span className="text-[9.5px] font-bold text-slate-500">
                    Global: ₹{defaultChauffeurRate.toLocaleString("en-IN")}/day
                  </span>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-300 bg-white focus-within:border-[#c59b27] overflow-hidden">
                  <span className="h-full px-2.5 bg-slate-100 border-r border-slate-300 text-xs font-black text-[#c59b27] flex items-center justify-center shrink-0">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    disabled={formRentalMode === "self_drive"}
                    value={formRentalMode === "self_drive" ? "" : formChauffeurRate}
                    onChange={(e) => setFormChauffeurRate(e.target.value)}
                    placeholder={
                      formRentalMode === "self_drive"
                        ? "Disabled (Self-Drive Only)"
                        : `Default (₹${defaultChauffeurRate}/day)`
                    }
                    className="w-full h-full px-2.5 bg-transparent border-none outline-none text-xs font-bold text-[#1c274c] disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
                <span className="block text-[9.5px] text-slate-500">
                  Leave empty to inherit Global Settings rate (₹{defaultChauffeurRate.toLocaleString("en-IN")}/day).
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 5: Vehicle Overview & Policies */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/40 hover:shadow-xs transition-all duration-200 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#1c274c] to-[#253360] text-[#f7d58b] flex items-center justify-center text-[11px] font-black shadow-2xs shrink-0 ring-1 ring-[#c59b27]/30">
                  05
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c]">
                      Vehicle Overview &amp; Policies
                    </h4>
                    <span className="text-[9.5px] font-bold text-slate-500 bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded">
                      Customer Experience
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-medium">
                    Detailed interior highlights, luxury sound system, luggage capacity, and chauffeured terms.
                  </p>
                </div>
              </div>
            </div>

            {/* Quick-add luxury feature badges */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Quick Feature Highlights (Click to add or remove)
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Reflects in catalog amenities
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  "Panoramic Sunroof",
                  "Harman Kardon Audio",
                  "Ventilated Leather Seats",
                  "Zero Security Hassle",
                  "Chauffeur Option Available",
                ].map((pill, i) => {
                  const isSelected = formDescription.includes(pill);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          const updated = formDescription
                            .replace(new RegExp(`( • ${pill}|${pill} • |${pill})`, "g"), "")
                            .trim();
                          setFormDescription(updated);
                        } else {
                          setFormDescription(
                            formDescription ? `${formDescription} • ${pill}` : pill
                          );
                        }
                      }}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all duration-150 cursor-pointer flex items-center gap-1.5 shadow-2xs ${
                        isSelected
                          ? "bg-amber-50 text-[#c59b27] border-amber-300 ring-1 ring-amber-400/30"
                          : "bg-slate-50 hover:bg-[#1c274c] text-slate-700 hover:text-[#f7d58b] border-slate-300 hover:border-[#1c274c]"
                      }`}
                    >
                      <span className="text-xs">{isSelected ? "✓" : "+"}</span>
                      <span>{pill}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AdminTextarea
              label="Vehicle Description & Rental Policy"
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Outline luxury trim features, sound system, leather seating, and chauffeured guidelines..."
              helperText="Highlight premium amenities, luggage capacity, and terms for web & mobile clients."
            />
          </div>

        </form>
      </AdminModal>

      {/* Publish / Clone to Another Hub Modal */}
      {isCloneModalOpen && cloningCar && (
        <AdminModal
          isOpen={isCloneModalOpen}
          onClose={() => {
            setIsCloneModalOpen(false);
            setCloningCar(null);
          }}
          title={`Publish ${cloningCar.name} to Another Hub`}
          subtitle="Deploy an independent regional fleet instance with its own quantity and inventory controls."
          size="md"
          footer={
            <div className="flex items-center justify-end gap-2.5 w-full">
              <AdminButton
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  setIsCloneModalOpen(false);
                  setCloningCar(null);
                }}
              >
                Cancel
              </AdminButton>
              <AdminButton
                type="submit"
                form="fleet-clone-form"
                variant="primary"
                size="md"
                disabled={isCloning}
                isLoading={isCloning}
                icon={<Copy className="w-3.5 h-3.5" />}
              >
                Publish to Hub
              </AdminButton>
            </div>
          }
        >
          {cloneError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 mb-4">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span className="font-semibold">{cloneError}</span>
            </div>
          )}

          <form id="fleet-clone-form" onSubmit={handlePublishToHubSubmit} className="space-y-4">
            {/* Source Vehicle Summary Card */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center gap-3.5">
              <img
                src={cloningCar.primary_image || "/assets/img/cars/1.jpg"}
                alt={cloningCar.name}
                className="w-16 h-12 rounded-xl border border-slate-200 object-cover shadow-2xs shrink-0"
              />
              <div className="min-w-0">
                <h4 className="text-sm font-black text-slate-900 truncate">{cloningCar.name}</h4>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#c59b27]" />
                    <span>{cloningCar.location?.name || "Delhi NCR Hub"}</span>
                  </span>
                  <span>•</span>
                  <span>{cloningCar.fleet_count || 1} Units</span>
                </div>
              </div>
            </div>

            <AdminSelect
              label="Target Rental Hub"
              required
              value={targetHubId}
              onChange={(e) => setTargetHubId(parseInt(e.target.value, 10))}
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id} disabled={loc.id === cloningCar.location_id}>
                  {loc.name} ({loc.city}) {loc.id === cloningCar.location_id ? "— Current Hub" : ""}
                </option>
              ))}
            </AdminSelect>

            <AdminInput
              label="Quantity at Target Hub (Total Fleet Units)"
              type="number"
              min="1"
              max="50"
              required
              icon={<Layers className="w-3.5 h-3.5 text-[#c59b27]" />}
              value={targetFleetCount}
              onChange={(e) => setTargetFleetCount(e.target.value)}
              placeholder="e.g. 2"
              helperText={`Specifies how many identical ${cloningCar.name} units are stationed at this new hub.`}
            />

            <div className="p-3 rounded-xl bg-slate-100/80 border border-slate-200 space-y-1">
              <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider block">
                Target URL Slug Preview:
              </span>
              <code className="text-xs font-mono font-bold text-[#1c274c] block break-all">
                {cloningCar.slug.replace(/-(delhi-ncr|delhi|gurgaon|lucknow|noida|airport)$/i, "")}-{locations.find((l) => l.id === targetHubId)?.slug || `hub-${targetHubId}`}
              </code>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Manage Fleet Categories Modal */}
      <AdminModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        title="Manage Fleet Categories"
        subtitle="Create, rename, reorder, or hide categories across Admin Fleet and public /cars filters."
        size="lg"
      >
        {catError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2 mb-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{catError}</span>
          </div>
        )}

        <form onSubmit={handleSaveCategory} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 mb-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#1c274c] m-0">
              {editingCat ? `Edit Category: ${editingCat.name}` : "Add New Category"}
            </h4>
            {editingCat && (
              <button
                type="button"
                onClick={resetCategoryForm}
                className="text-xs font-bold text-[#8d6910] hover:underline bg-transparent border-0 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <AdminInput
              label="Category Name"
              required
              value={catName}
              onChange={(e) => {
                const v = e.target.value;
                setCatName(v);
                if (!editingCat) {
                  setCatSlug(
                    v
                      .toLowerCase()
                      .trim()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "")
                  );
                }
              }}
              placeholder="e.g. Electric SUVs"
            />
            <AdminInput
              label="URL Slug"
              required
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              placeholder="e.g. electric-suvs"
              className="font-mono text-xs"
            />
            <AdminInput
              label="Sort Order"
              type="number"
              value={catSortOrder}
              onChange={(e) => setCatSortOrder(e.target.value)}
              placeholder="0"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <AdminCheckbox
              label="Active & visible in public /cars filter"
              checked={catIsActive}
              onChange={(e) => setCatIsActive(e.target.checked)}
            />
            <AdminButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={catSaving}
              isLoading={catSaving}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              {editingCat ? "Update Category" : "Create Category"}
            </AdminButton>
          </div>
        </form>

        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {categoriesState.map((cat) => {
            const carCount = cat._count?.cars ?? 0;
            const active = cat.is_active !== false;
            return (
              <div
                key={cat.id}
                className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#1c274c]">{cat.name}</span>
                    <code className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                      {cat.slug}
                    </code>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {active ? "Visible" : "Hidden"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 mb-0">
                    {carCount} {carCount === 1 ? "vehicle" : "vehicles"} assigned • Order #{cat.sort_order ?? 0}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <AdminButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => startEditCategory(cat)}
                  >
                    Edit
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleToggleCategoryActive(cat)}
                  >
                    {active ? "Hide" : "Show"}
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={carCount > 0}
                    title={
                      carCount > 0
                        ? "Reassign vehicles before deleting this category"
                        : "Delete category"
                    }
                    onClick={() => handleDeleteCategory(cat)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  </AdminButton>
                </div>
              </div>
            );
          })}
        </div>
      </AdminModal>
    </PageContainer>
  );
}
