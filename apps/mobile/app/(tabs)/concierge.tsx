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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/services/api";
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
} from "lucide-react-native";

export default function ConciergeAndFaqsScreen() {
  const insets = useSafeAreaInsets();
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [phoneRaw, setPhoneRaw] = useState("+9198800003301");
  const [whatsappDigits, setWhatsappDigits] = useState("9198800003301");
  const [selectedFaq, setSelectedFaq] = useState<FaqItem | null>(null);
  const [faqQuery, setFaqQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [faqRes, locRes, setRes] = await Promise.all([
        api.cms.getFaqs(),
        api.locations.getLocations(),
        api.cms.getSettings(),
      ]);
      if (faqRes.success && Array.isArray(faqRes.data)) {
        setFaqs(faqRes.data);
      }
      if (locRes.success && Array.isArray(locRes.data)) {
        setLocations(locRes.data);
      }
      if (setRes.success && setRes.data?.site) {
        const waRaw = setRes.data.faqChatbot?.whatsappNumber || setRes.data.site.whatsappRaw || setRes.data.site.whatsapp || "9198800003301";
        const digits = String(waRaw).replace(/[^0-9]/g, "");
        setWhatsappDigits(digits.length === 10 ? `91${digits}` : digits);
        if (setRes.data.site.phoneRaw) {
          setPhoneRaw(setRes.data.site.phoneRaw);
        }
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

  const openWhatsApp = (message?: string) => {
    const text = message || "Hi PrimeRides Concierge, I need quick help with a self-drive rental.";
    Linking.openURL(
      `https://api.whatsapp.com/send?phone=${whatsappDigits}&text=${encodeURIComponent(text)}`
    ).catch(() => {});
  };

  const openCall = () => {
    Linking.openURL(`tel:${phoneRaw}`).catch(() => {});
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View>
          <Text style={styles.headerEyebrow}>24/7 CONCIERGE DESK</Text>
          <Text style={styles.headerTitle}>Hubs &amp; Quick FAQs</Text>
        </View>
        <TouchableOpacity style={styles.callChip} onPress={openCall}>
          <PhoneCall size={14} color="#090e1a" />
          <Text style={styles.callChipText}>Call Us</Text>
        </TouchableOpacity>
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
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.assistantTitle}>PrimeRides Quick Help</Text>
              <Text style={styles.assistantSub}>
                Tap any question below for an instant answer &amp; WhatsApp support
              </Text>
            </View>
            {selectedFaq && (
              <TouchableOpacity
                onPress={() => setSelectedFaq(null)}
                style={styles.resetBtn}
              >
                <RotateCcw size={14} color="#cbd5e1" />
              </TouchableOpacity>
            )}
          </View>

          {selectedFaq ? (
            <View style={styles.answerBody}>
              <View style={styles.userQuestionBubble}>
                <Text style={styles.userQuestionText}>{selectedFaq.question}</Text>
              </View>
              <View style={styles.botAnswerBubble}>
                <Text style={styles.botAnswerText}>{selectedFaq.answer}</Text>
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
              </View>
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
                </View>
              )}
            </View>
          )}
        </View>

        {/* Operating Hubs */}
        <Text style={styles.sectionTitle}>Operating Cities &amp; Valet Hubs</Text>
        {locations.map((loc) => (
          <View key={loc.id} style={styles.hubCard}>
            <View style={styles.hubIcon}>
              <MapPin size={18} color="#9a7514" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.hubName}>{loc.name}</Text>
              <Text style={styles.hubCity}>{loc.city}</Text>
              {loc.address ? <Text style={styles.hubAddr}>{loc.address}</Text> : null}
            </View>
            <TouchableOpacity
              style={styles.hubWaBtn}
              onPress={() =>
                openWhatsApp(`Hi PrimeRides ${loc.name} desk, I need help booking a car.`)
              }
            >
              <MessageCircle size={15} color="#ffffff" />
              <Text style={styles.hubWaText}>Chat</Text>
            </TouchableOpacity>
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
          </View>
          <ChevronRight size={18} color="#ffffff" />
        </TouchableOpacity>
      </ScrollView>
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
    paddingBottom: 32,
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
});
