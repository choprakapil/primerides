import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  Linking,
  RefreshControl,
  Modal,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, API_BASE_URL } from "../../src/services/api";
import { useCmsStore, openWhatsappChat, type BlogSummary } from "../../src/stores/cmsStore";
import { FaqItem, Location } from "../../src/types";
import {
  Search,
  ChevronRight,
  MessageCircle,
  PhoneCall,
  MapPin,
  RotateCcw,
  Sparkles,
  HelpCircle,
  FileText,
  Send,
  X,
  Star,
  BookOpen,
} from "lucide-react-native";

export default function ConciergeAndFaqsScreen() {
  const insets = useSafeAreaInsets();
  const {
    whatsappDigits,
    phoneRaw,
    policies,
    faqChatbot,
    hubMetaBySlug,
    destinationsItems,
    reviews,
    blogs,
    loadCms,
  } = useCmsStore();

  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [activePolicy, setActivePolicy] = useState<{ title: string; bodyText: string } | null>(null);
  const [activeBlog, setActiveBlog] = useState<BlogSummary | null>(null);
  const [selectedFaq, setSelectedFaq] = useState<FaqItem | null>(null);
  const [faqQuery, setFaqQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Quick CRM Inquiry Form
  const [inqName, setInqName] = useState("");
  const [inqPhone, setInqPhone] = useState("");
  const [inqMsg, setInqMsg] = useState("");
  const [inqSending, setInqSending] = useState(false);

  const loadData = async () => {
    try {
      const [faqRes, locRes] = await Promise.all([
        api.cms.getFaqs(),
        api.locations.getLocations(),
        loadCms(),
      ]);
      if (faqRes.success && Array.isArray(faqRes.data)) {
        setFaqs(faqRes.data);
      }
      if (locRes.success && Array.isArray(locRes.data)) {
        setLocations(locRes.data);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter(
      (f) => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q)
    );
  }, [faqs, faqQuery]);

  const openWhatsApp = (message?: string, customNumber?: string) => {
    const text = message || "Hi PrimeRides Concierge, I need quick help with a self-drive rental.";
    openWhatsappChat(customNumber || faqChatbot.whatsappNumber || whatsappDigits, text, whatsappDigits);
  };

  const getHubWhatsapp = (loc: Location) => {
    const bySlug = hubMetaBySlug[loc.slug]?.whatsappNumber;
    if (bySlug) return bySlug;
    const byDest = destinationsItems.find(
      (d) =>
        d.city &&
        (loc.city.toLowerCase().includes(d.city.toLowerCase()) ||
          loc.name.toLowerCase().includes(d.city.toLowerCase()))
    )?.whatsappNumber;
    return byDest || whatsappDigits;
  };

  const openCall = () => {
    Linking.openURL(`tel:${phoneRaw}`).catch(() => {});
  };

  const handleSubmitInquiry = async () => {
    if (inqName.trim().length < 2 || inqPhone.trim().length < 10) {
      Alert.alert("Required", "Please enter your name and valid 10-digit mobile number.");
      return;
    }
    setInqSending(true);
    const res = await api.contact.submitInquiry({
      name: inqName.trim(),
      phone: inqPhone.trim(),
      message: inqMsg.trim() || "Quick rental inquiry from Mobile App",
    });
    setInqSending(false);
    if (res.success) {
      Alert.alert("Inquiry Sent", "Our concierge team received your request and will reach out shortly!");
      setInqName("");
      setInqPhone("");
      setInqMsg("");
    } else {
      Alert.alert("Could Not Submit", res.error || "Please try again or tap WhatsApp below.");
    }
  };

  const stripHtml = (html: string) =>
    String(html || "")
      .replace(/<\/(p|li|h1|h2|h3|h4|div|br)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View>
          <Text style={styles.headerEyebrow}>24/7 CONCIERGE DESK</Text>
          <Text style={styles.headerTitle}>Hubs &amp; Quick FAQs</Text>
          <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
        <TouchableOpacity style={styles.callChip} onPress={openCall}>
          <PhoneCall size={14} color="#090e1a" />
          <Text style={styles.callChipText}>Call Us</Text>
        </TouchableOpacity>
        <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor="#c59b27"
          />
        }
      >
        {/* Interactive FAQ Assistant Card */}
        <View style={styles.assistantCard}>
          <View style={styles.assistantHeader}>
            <View style={styles.assistantIcon}>
              <HelpCircle size={18} color="#e2b444" />
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.assistantTitle}>PrimeRides Quick Help</Text>
              <Text style={styles.assistantSub}>
                Tap any question below for an instant answer &amp; WhatsApp support
              </Text>
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
            {selectedFaq && (
              <TouchableOpacity
                onPress={() => setSelectedFaq(null)}
                style={styles.resetBtn}
              >
                <RotateCcw size={14} color="#cbd5e1" />
              </TouchableOpacity>
            )}
            <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>

          {selectedFaq ? (
            <View style={styles.answerBody}>
              <View style={styles.userQuestionBubble}>
                <Text style={styles.userQuestionText}>{selectedFaq.question}</Text>
                <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
              <View style={styles.botAnswerBubble}>
                <Text style={styles.botAnswerText}>{selectedFaq.answer}</Text>
                <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
              <View style={styles.answerCtaRow}>
                <TouchableOpacity
                  style={styles.waCtaBtn}
                  onPress={() =>
                    openWhatsApp(
                      `Hi PrimeRides, I checked the FAQ "${selectedFaq.question}" and need more help.`
                    )
                  }
                >
                  <MessageCircle size={15} color="#ffffff" />
                  <Text style={styles.waCtaText}>Chat on WhatsApp</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.askAnotherBtn}
                  onPress={() => setSelectedFaq(null)}
                >
                  <Text style={styles.askAnotherText}>All Questions</Text>
                </TouchableOpacity>
                <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
          ) : (
            <View style={styles.faqPickerBody}>
              {faqs.length > 4 && (
                <View style={styles.faqSearchBox}>
                  <Search size={14} color="#64748b" />
                  <TextInput
                    style={styles.faqSearchInput}
                    placeholder="Filter FAQ questions..."
                    placeholderTextColor="#94a3b8"
                    value={faqQuery}
                    onChangeText={setFaqQuery}
                  />
                  <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
              )}

              {loading ? (
                <ActivityIndicator color="#c59b27" style={{ marginVertical: 20 }} />
              ) : filteredFaqs.length === 0 ? (
                <Text style={styles.emptyText}>No matching FAQs found.</Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {filteredFaqs.map((faq) => (
                    <TouchableOpacity
                      key={String(faq.id)}
                      style={styles.faqRowBtn}
                      onPress={() => setSelectedFaq(faq)}
                    >
                      <Text style={styles.faqRowText}>{faq.question}</Text>
                      <ChevronRight size={16} color="#c59b27" />
                    </TouchableOpacity>
                  ))}
                  <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
              )}
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
          )}
          <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>

        {/* Operating Hubs */}
        <Text style={styles.sectionTitle}>Operating Cities &amp; Valet Hubs</Text>
        {locations.map((loc) => (
          <View key={loc.id} style={styles.hubCard}>
            <View style={styles.hubIcon}>
              <MapPin size={18} color="#9a7514" />
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.hubName}>{loc.name}</Text>
              <Text style={styles.hubCity}>{loc.city}</Text>
              {loc.address ? <Text style={styles.hubAddr}>{loc.address}</Text> : null}
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
            <TouchableOpacity
              style={styles.hubWaBtn}
              onPress={() =>
                openWhatsApp(
                  `Hi PrimeRides ${loc.name} desk, I need help booking a car.`,
                  getHubWhatsapp(loc)
                )
              }
            >
              <MessageCircle size={15} color="#ffffff" />
              <Text style={styles.hubWaText}>Chat</Text>
            </TouchableOpacity>
            <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
        ))}

        {/* Direct WhatsApp Banner */}
        <TouchableOpacity style={styles.whatsappBanner} onPress={() => openWhatsApp()}>
          <Sparkles size={18} color="#e2b444" />
          <View style={{ flex: 1 }}>
            <Text style={styles.waBannerTitle}>Need Wedding or VIP Chauffeur?</Text>
            <Text style={styles.waBannerSub}>
              Connect directly with our 24/7 WhatsApp booking desk in seconds.
            </Text>
            <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
          <ChevronRight size={18} color="#ffffff" />
        </TouchableOpacity>

        {/* Quick Inquiry CRM Form */}
        <View style={styles.inquiryCard}>
          <Text style={styles.inquiryTitle}>Request a Callback</Text>
          <Text style={styles.inquirySub}>
            Share your trip dates or car requirement and our concierge desk will call you back.
          </Text>
          <TextInput
            style={styles.inqInput}
            placeholder="Your Full Name *"
            placeholderTextColor="#94a3b8"
            value={inqName}
            onChangeText={setInqName}
          />
          <TextInput
            style={styles.inqInput}
            placeholder="Mobile / WhatsApp Number *"
            placeholderTextColor="#94a3b8"
            value={inqPhone}
            onChangeText={setInqPhone}
            keyboardType="phone-pad"
          />
          <TextInput
            style={[styles.inqInput, { minHeight: 68, textAlignVertical: "top" }]}
            placeholder="Car model, city hub, or dates (optional)"
            placeholderTextColor="#94a3b8"
            value={inqMsg}
            onChangeText={setInqMsg}
            multiline
          />
          <TouchableOpacity
            style={[styles.inqBtn, inqSending && { opacity: 0.7 }]}
            onPress={handleSubmitInquiry}
            disabled={inqSending}
          >
            <Send size={15} color="#090e1a" />
            <Text style={styles.inqBtnText}>
              {inqSending ? "Sending..." : "Submit Callback Inquiry"}
            </Text>
          </TouchableOpacity>
          <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>

        {/* Customer Reviews */}
        {reviews.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Text style={styles.sectionTitle}>Verified Explorer Reviews</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {reviews.map((rev) => (
                <View key={String(rev.id)} style={styles.reviewCard}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginBottom: 6 }}>
                    {Array.from({ length: Math.min(5, Math.max(1, rev.rating)) }).map((_, i) => (
                      <Star key={i} size={12} color="#e2b444" fill="#e2b444" />
                    ))}
                  </View>
                  <Text style={styles.reviewBody} numberOfLines={4}>
                    &ldquo;{rev.text}&rdquo;
                  </Text>
                  <Text style={styles.reviewAuthor}>{rev.name}</Text>
                  <Text style={styles.reviewTrip}>{rev.trip}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Travel Journal & Guides */}
        {blogs.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Text style={styles.sectionTitle}>Travel Journal &amp; Guides</Text>
            {blogs.slice(0, 4).map((b) => (
              <TouchableOpacity
                key={String(b.id)}
                style={styles.policyRow}
                onPress={() => setActiveBlog(b)}
              >
                <BookOpen size={16} color="#9a7514" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.policyTitle} numberOfLines={1}>{b.title}</Text>
                  <Text style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                    {b.categoryName} {b.readTime ? `• ${b.readTime}` : ""}
                  </Text>
                </View>
                <ChevronRight size={16} color="#94a3b8" />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Dynamic Rental Policies */}
        {policies.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Text style={styles.sectionTitle}>Rental Policies &amp; Legal</Text>
            {policies.map((pol) => (
              <TouchableOpacity
                key={pol.id}
                style={styles.policyRow}
                onPress={() =>
                  setActivePolicy({
                    title: pol.title,
                    bodyText: stripHtml(pol.contentHtml || pol.description || ""),
                  })
                }
              >
                <FileText size={16} color="#9a7514" />
                <Text style={styles.policyTitle}>{pol.title}</Text>
                <ChevronRight size={16} color="#94a3b8" />
              </TouchableOpacity>
            ))}
            <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
        )}
      </ScrollView>

      <Modal visible={!!activePolicy} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activePolicy?.title}</Text>
              <TouchableOpacity onPress={() => setActivePolicy(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
              <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>{activePolicy?.bodyText}</Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActivePolicy(null)}>
              <Text style={styles.modalBtnText}>Close Policy</Text>
            </TouchableOpacity>
            <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
          <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
      </Modal>
      <Modal visible={!!activeBlog} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>{activeBlog?.title}</Text>
              <TouchableOpacity onPress={() => setActiveBlog(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <Text style={styles.modalBody}>
                {stripHtml(activeBlog?.content || activeBlog?.summary || "")}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setActiveBlog(null)}>
              <Text style={styles.modalBtnText}>Close Article</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  header: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 18,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "#9a7514",
    letterSpacing: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#090e1a",
  },
  callChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#e2b444",
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  callChipText: {
    color: "#090e1a",
    fontSize: 12,
    fontWeight: "800",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 112,
  },
  assistantCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 22,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 4,
  },
  assistantHeader: {
    backgroundColor: "#090e1a",
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  assistantIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(197, 155, 39, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  assistantTitle: {
    color: "#ffffff",
    fontSize: 14.5,
    fontWeight: "800",
  },
  assistantSub: {
    color: "#cbd5e1",
    fontSize: 11,
    marginTop: 2,
  },
  resetBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  faqPickerBody: {
    padding: 14,
  },
  faqSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  faqSearchInput: {
    flex: 1,
    color: "#090e1a",
    fontSize: 13,
  },
  faqRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  faqRowText: {
    flex: 1,
    color: "#090e1a",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  answerBody: {
    padding: 14,
    gap: 10,
  },
  userQuestionBubble: {
    alignSelf: "flex-end",
    maxWidth: "88%",
    backgroundColor: "#090e1a",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
  },
  userQuestionText: {
    color: "#ffffff",
    fontSize: 12.5,
    fontWeight: "700",
  },
  botAnswerBubble: {
    alignSelf: "flex-start",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 13,
    borderRadius: 14,
  },
  botAnswerText: {
    color: "#1e293b",
    fontSize: 13,
    lineHeight: 19,
  },
  answerCtaRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  waCtaBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#16a34a",
    paddingVertical: 11,
    borderRadius: 11,
  },
  waCtaText: {
    color: "#ffffff",
    fontSize: 12.5,
    fontWeight: "800",
  },
  askAnotherBtn: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 11,
  },
  askAnotherText: {
    color: "#856404",
    fontSize: 12.5,
    fontWeight: "800",
  },
  emptyText: {
    color: "#64748b",
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#090e1a",
    marginBottom: 10,
  },
  hubCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 10,
  },
  hubIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  hubName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#090e1a",
  },
  hubCity: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#9a7514",
    marginTop: 1,
  },
  hubAddr: {
    fontSize: 11.5,
    color: "#64748b",
    marginTop: 2,
  },
  hubWaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#16a34a",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  hubWaText: {
    color: "#ffffff",
    fontSize: 11.5,
    fontWeight: "700",
  },
  whatsappBanner: {
    marginTop: 10,
    backgroundColor: "#090e1a",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  waBannerTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  waBannerSub: {
    color: "#cbd5e1",
    fontSize: 11.5,
    marginTop: 2,
  },
  inquiryCard: {
    marginTop: 18,
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 10,
  },
  inquiryTitle: { fontSize: 15, fontWeight: "800", color: "#090e1a" },
  inquirySub: { fontSize: 12, color: "#64748b", marginTop: -4, lineHeight: 17 },
  inqInput: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: "#090e1a",
  },
  inqBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#e2b444",
    paddingVertical: 12,
    borderRadius: 12,
  },
  inqBtnText: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  policyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    padding: 13,
    marginBottom: 8,
  },
  policyTitle: { flex: 1, color: "#090e1a", fontSize: 13.5, fontWeight: "700" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(9, 14, 26, 0.58)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#ffffff", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 },
  modalTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: "800", color: "#090e1a", flex: 1, paddingRight: 10 },
  modalBody: { fontSize: 13, lineHeight: 20, color: "#334155" },
  modalBtn: { marginTop: 14, backgroundColor: "#090e1a", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  modalBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  reviewCard: {
    width: 245,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 16,
    padding: 14,
  },
  reviewBody: { color: "#334155", fontSize: 12.5, lineHeight: 18, marginBottom: 8 },
  reviewAuthor: { color: "#090e1a", fontSize: 13, fontWeight: "800" },
  reviewTrip: { color: "#9a7514", fontSize: 11, fontWeight: "700" },
});
