import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  ScrollView,
  Switch,
  Modal,
  Image,
  Platform,
  Linking,
  RefreshControl,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { client, resolveMediaUrl } from '../api/client';
import { HolyGraceColors, Shadows } from '../theme/colors';

interface HelpBoardScreenProps {
  onClose?: () => void;
}

type HelpPostType = 'NEED_HELP' | 'OFFER_HELP';
type HelpPostCategory =
  | 'FINANCIAL'
  | 'HEALTH_BLOOD'
  | 'JOB_BUSINESS'
  | 'GROCERIES'
  | 'TRANSPORT'
  | 'GOODS'
  | 'VOLUNTEER'
  | 'EDUCATION'
  | 'OTHER';

const CATEGORIES: { key: HelpPostCategory; label: string }[] = [
  { key: 'FINANCIAL', label: 'Dana / Finansial' },
  { key: 'HEALTH_BLOOD', label: 'Kesehatan & Donor' },
  { key: 'GROCERIES', label: 'Sembako' },
  { key: 'JOB_BUSINESS', label: 'Pekerjaan & Usaha' },
  { key: 'TRANSPORT', label: 'Transportasi' },
  { key: 'GOODS', label: 'Barang Layak Pakai' },
  { key: 'VOLUNTEER', label: 'Tenaga & Relawan' },
  { key: 'EDUCATION', label: 'Pendidikan' },
  { key: 'OTHER', label: 'Lainnya' },
];

const CATEGORY_MAP: Record<string, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c.label])
);

const STATUS_INFO: Record<string, { label: string; bg: string; color: string }> = {
  PENDING_REVIEW: { label: 'Menunggu Moderasi', bg: '#FEF3C7', color: '#92400E' },
  APPROVED: { label: 'Tayang (Terverifikasi)', bg: '#DCFCE7', color: '#166534' },
  HANDLED_BY_CHURCH: { label: 'Ditangani Diakonia', bg: '#DBEAFE', color: '#1E40AF' },
  REJECTED: { label: 'Belum Dapat Tayang', bg: '#FEE2E2', color: '#991B1B' },
  FULFILLED: { label: 'Terpenuhi', bg: '#F3E8FF', color: '#6B21A8' },
  CLOSED: { label: 'Ditutup', bg: '#F1F5F9', color: '#475569' },
};

function formatCurrency(val?: number | null) {
  if (!val) return null;
  return 'Rp ' + Math.round(val).toLocaleString('id-ID');
}

function openWhatsApp(phone?: string | null, text?: string) {
  if (!phone) return;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return;
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  const url = `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  Linking.openURL(url).catch(() => {});
}

export default function HelpBoardScreen({ onClose }: HelpBoardScreenProps) {
  const [activeTab, setActiveTab] = useState<'ALL' | 'NEED_HELP' | 'OFFER_HELP' | 'MY_POSTS'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [feedPosts, setFeedPosts] = useState<any[]>([]);
  const [myPosts, setMyPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Post Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formType, setFormType] = useState<HelpPostType>('NEED_HELP');
  const [formCategory, setFormCategory] = useState<HelpPostCategory>('GROCERIES');
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formTargetAmount, setFormTargetAmount] = useState('');
  const [formUrgent, setFormUrgent] = useState(false);
  const [formAnonymous, setFormAnonymous] = useState(false);
  const [formPhotoUrl, setFormPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Respond Modal
  const [respondPost, setRespondPost] = useState<any | null>(null);
  const [respondMessage, setRespondMessage] = useState('');
  const [respondPhone, setRespondPhone] = useState('');
  const [responding, setResponding] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [feedRes, myRes] = await Promise.all([
        client.get('/help', {
          params: {
            type: activeTab === 'NEED_HELP' || activeTab === 'OFFER_HELP' ? activeTab : undefined,
            category: selectedCategory || undefined,
          },
        }),
        client.get('/help/my'),
      ]);
      setFeedPosts(feedRes.data || []);
      setMyPosts(myRes.data || []);
    } catch (err: any) {
      console.log('Failed to load help board:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, selectedCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const resetForm = () => {
    setFormType('NEED_HELP');
    setFormCategory('GROCERIES');
    setFormTitle('');
    setFormDesc('');
    setFormLocation('');
    setFormContact('');
    setFormTargetAmount('');
    setFormUrgent(false);
    setFormAnonymous(false);
    setFormPhotoUrl(null);
  };

  const handlePickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        alert('Izin akses galeri diperlukan untuk melampirkan foto.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.75,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];

      setUploadingPhoto(true);
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const resp = await fetch(asset.uri);
        const blob = await resp.blob();
        formData.append('file', blob, `help-photo-${Date.now()}.jpg`);
      } else {
        const filename = asset.uri.split('/').pop() || `help-photo-${Date.now()}.jpg`;
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';
        formData.append('file', { uri: asset.uri, name: filename, type } as any);
      }

      const uploadRes = await client.post('/help/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFormPhotoUrl(uploadRes.data.photoUrl);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal mengunggah foto lampiran.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitPost = async () => {
    if (formTitle.trim().length < 4) {
      alert('Judul minimal 4 karakter.');
      return;
    }
    if (formDesc.trim().length < 10) {
      alert('Deskripsi minimal 10 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      await client.post('/help', {
        type: formType,
        category: formCategory,
        title: formTitle.trim(),
        description: formDesc.trim(),
        location: formLocation.trim() || undefined,
        contactPhone: formContact.trim() || undefined,
        targetAmount:
          formCategory === 'FINANCIAL' && formTargetAmount.trim()
            ? Number(formTargetAmount.replace(/\D/g, ''))
            : undefined,
        urgency: formUrgent ? 'URGENT' : 'NORMAL',
        isAnonymous: formType === 'NEED_HELP' ? formAnonymous : false,
        photoUrl: formPhotoUrl || undefined,
      });

      alert(
        'Kiriman berhasil dikirim! Tim Diakonia / Pengurus gereja akan memeriksa kiriman Anda sebelum ditayangkan.'
      );
      resetForm();
      setIsCreateOpen(false);
      setActiveTab('MY_POSTS');
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.error || err.message || 'Gagal mengirim kiriman.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitResponse = async () => {
    if (!respondPost) return;
    if (respondMessage.trim().length < 3) {
      alert('Tuliskan pesan singkat minimal 3 karakter.');
      return;
    }

    setResponding(true);
    try {
      await client.post(`/help/${respondPost.id}/respond`, {
        message: respondMessage.trim(),
        contactPhone: respondPhone.trim() || undefined,
      });
      alert(
        respondPost.isAnonymous
          ? 'Terima kasih atas kepedulian Anda! Tim Diakonia akan membantu menghubungkan bantuan Anda.'
          : 'Terima kasih! Pesan Anda telah dikirimkan ke jemaat terkait.'
      );
      setRespondPost(null);
      setRespondMessage('');
      setRespondPhone('');
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.error || err.message || 'Gagal mengirim respon.');
    } finally {
      setResponding(false);
    }
  };

  const handleMarkFulfilled = async (postId: string) => {
    try {
      await client.patch(`/help/${postId}/fulfill`);
      alert('Puji Tuhan! Kiriman berhasil ditandai terpenuhi.');
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal memperbarui status.');
    }
  };

  const renderFeedItem = ({ item }: { item: any }) => {
    const isNeed = item.type === 'NEED_HELP';
    return (
      <View style={styles.postCard}>
        <View style={styles.badgeRow}>
          <View style={[styles.typeBadge, isNeed ? styles.needBadge : styles.offerBadge]}>
            <Text style={[styles.typeBadgeText, isNeed ? styles.needBadgeText : styles.offerBadgeText]}>
              {isNeed ? 'Butuh Bantuan' : 'Tawarkan Bantuan'}
            </Text>
          </View>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>{CATEGORY_MAP[item.category] || item.category}</Text>
          </View>
          {item.urgency === 'URGENT' && (
            <View style={styles.urgentBadge}>
              <Ionicons name="alert-circle" size={11} color="#fff" />
              <Text style={styles.urgentBadgeText}>MENDESAK</Text>
            </View>
          )}
        </View>

        <View style={styles.verifiedRow}>
          <Ionicons name="shield-checkmark" size={13} color="#059669" />
          <Text style={styles.verifiedText}>Terverifikasi Gereja</Text>
        </View>

        <Text style={styles.postTitle}>{item.title}</Text>
        <Text style={styles.postDesc}>{item.description}</Text>

        {item.photoUrl ? (
          <Image
            source={{ uri: resolveMediaUrl(item.photoUrl) }}
            style={styles.postPhoto}
            resizeMode="cover"
          />
        ) : null}

        {item.category === 'FINANCIAL' && item.targetAmount ? (
          <View style={styles.amountBox}>
            <Ionicons name="cash-outline" size={15} color="#047857" />
            <Text style={styles.amountText}>
              Kebutuhan Dana: {formatCurrency(item.targetAmount)}
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name={item.isAnonymous ? 'eye-off-outline' : 'person-outline'} size={13} color="#64748b" />
            <Text style={styles.metaText}>{item.author?.name || 'Jemaat Terverifikasi'}</Text>
          </View>
          {item.location ? (
            <View style={styles.metaItem}>
              <Ionicons name="location-outline" size={13} color="#64748b" />
              <Text style={styles.metaText}>{item.location}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.responseCountText}>
            {item.responseCount > 0
              ? `${item.responseCount} jemaat sudah merespon`
              : 'Belum ada yang merespon'}
          </Text>

          {!item.isMine && (
            <TouchableOpacity
              style={[styles.helpBtn, item.hasResponded && styles.helpBtnDone]}
              onPress={() => {
                setRespondPost(item);
                setRespondMessage('');
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name={item.hasResponded ? 'checkmark-circle' : 'heart'}
                size={15}
                color="#fff"
              />
              <Text style={styles.helpBtnText}>
                {item.hasResponded
                  ? 'Sudah Merespon'
                  : isNeed
                  ? 'Saya Ingin Membantu'
                  : 'Saya Membutuhkan'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderMyPostItem = ({ item }: { item: any }) => {
    const st = STATUS_INFO[item.status] || STATUS_INFO.PENDING_REVIEW;
    return (
      <View style={styles.postCard}>
        <View style={styles.badgeRow}>
          <View style={[styles.typeBadge, { backgroundColor: st.bg }]}>
            <Text style={[styles.typeBadgeText, { color: st.color }]}>{st.label}</Text>
          </View>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>{CATEGORY_MAP[item.category] || item.category}</Text>
          </View>
        </View>

        <Text style={styles.postTitle}>{item.title}</Text>
        <Text style={styles.postDesc}>{item.description}</Text>

        {item.photoUrl ? (
          <Image
            source={{ uri: resolveMediaUrl(item.photoUrl) }}
            style={styles.postPhoto}
            resizeMode="cover"
          />
        ) : null}

        {item.moderationNote ? (
          <View style={styles.noteBox}>
            <Text style={styles.noteLabel}>Catatan Pengurus / Diakonia:</Text>
            <Text style={styles.noteText}>{item.moderationNote}</Text>
          </View>
        ) : null}

        {item.responses && item.responses.length > 0 ? (
          <View style={styles.myResponsesBox}>
            <Text style={styles.myResponsesTitle}>
              Jemaat yang Merespon ({item.responses.length})
            </Text>
            {item.responses.map((r: any) => (
              <View key={r.id} style={styles.myResponseItem}>
                <Text style={styles.myResponseHelper}>
                  {r.helper?.name} {r.helper?.rayon ? `(${r.helper.rayon})` : ''}
                </Text>
                <Text style={styles.myResponseMsg}>{r.message}</Text>
                {r.mediatedByDiakonia ? (
                  <Text style={styles.mediatedText}>
                    Akan dihubungkan melalui Tim Diakonia untuk menjaga privasi Anda.
                  </Text>
                ) : r.contactPhone ? (
                  <TouchableOpacity
                    style={styles.waBtn}
                    onPress={() =>
                      openWhatsApp(
                        r.contactPhone,
                        `Shalom ${r.helper?.name}, terima kasih telah merespon kiriman "${item.title}" di Eklesia.`
                      )
                    }
                  >
                    <Ionicons name="logo-whatsapp" size={14} color="#fff" />
                    <Text style={styles.waBtnText}>Hubungi via WhatsApp</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {item.status === 'APPROVED' && (
          <TouchableOpacity
            style={styles.fulfillBtn}
            onPress={() => handleMarkFulfilled(item.id)}
          >
            <Ionicons name="checkmark-done" size={16} color="#fff" />
            <Text style={styles.fulfillBtnText}>Tandai Sudah Terpenuhi</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Ruang Tolong-Menolong</Text>
          <Text style={styles.headerSub}>Saling mengasihi • Dimoderasi Diakonia</Text>
        </View>
        <TouchableOpacity
          style={styles.createHeaderBtn}
          onPress={() => setIsCreateOpen(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.createHeaderBtnText}>Buat</Text>
        </TouchableOpacity>
      </View>

      {/* Main Tabs */}
      <View style={styles.tabBar}>
        {[
          { key: 'ALL', label: 'Semua' },
          { key: 'NEED_HELP', label: 'Butuh' },
          { key: 'OFFER_HELP', label: 'Tawarkan' },
          { key: 'MY_POSTS', label: `Kiriman Saya (${myPosts.length})` },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setActiveTab(t.key as any)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Category Filter Strip (for public feed tabs) */}
      {activeTab !== 'MY_POSTS' && (
        <View style={styles.catStripWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catStrip}>
            <TouchableOpacity
              style={[styles.catChip, selectedCategory === '' && styles.catChipActive]}
              onPress={() => setSelectedCategory('')}
            >
              <Text style={[styles.catChipText, selectedCategory === '' && styles.catChipTextActive]}>
                Semua Kategori
              </Text>
            </TouchableOpacity>
            {CATEGORIES.map((c) => {
              const active = selectedCategory === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => setSelectedCategory(active ? '' : c.key)}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* List */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={HolyGraceColors.navySecondary} />
        </View>
      ) : (
        <FlatList
          data={activeTab === 'MY_POSTS' ? myPosts : feedPosts}
          keyExtractor={(item) => item.id}
          renderItem={activeTab === 'MY_POSTS' ? renderMyPostItem : renderFeedItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="heart-circle-outline" size={48} color="#cbd5e1" />
              <Text style={styles.emptyTitle}>
                {activeTab === 'MY_POSTS'
                  ? 'Anda belum membuat kiriman'
                  : 'Belum ada kiriman tayang saat ini'}
              </Text>
              <Text style={styles.emptySub}>
                Tekan tombol "+ Buat" di pojok kanan atas untuk meminta atau menawarkan bantuan.
              </Text>
            </View>
          }
        />
      )}

      {/* CREATE POST MODAL */}
      <Modal visible={isCreateOpen} animationType="slide" onRequestClose={() => setIsCreateOpen(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setIsCreateOpen(false)} style={styles.backBtn}>
              <Ionicons name="close" size={22} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Buat Kiriman Tolong-Menolong</Text>
          </View>

          <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.infoBanner}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#1D4ED8" />
              <Text style={styles.infoBannerText}>
                Demi kenyamanan bersama, setiap kiriman akan diperiksa terlebih dahulu oleh pengurus / Tim Diakonia sebelum ditayangkan.
              </Text>
            </View>

            {/* 2-Way Toggle */}
            <Text style={styles.fieldLabel}>Jenis Kiriman *</Text>
            <View style={styles.twoWayRow}>
              <TouchableOpacity
                style={[styles.twoWayBtn, formType === 'NEED_HELP' && styles.twoWayNeedActive]}
                onPress={() => setFormType('NEED_HELP')}
              >
                <Text
                  style={[
                    styles.twoWayBtnText,
                    formType === 'NEED_HELP' && { color: '#BE123C', fontWeight: '700' },
                  ]}
                >
                  Butuh Bantuan
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.twoWayBtn, formType === 'OFFER_HELP' && styles.twoWayOfferActive]}
                onPress={() => setFormType('OFFER_HELP')}
              >
                <Text
                  style={[
                    styles.twoWayBtnText,
                    formType === 'OFFER_HELP' && { color: '#0F766E', fontWeight: '700' },
                  ]}
                >
                  Tawarkan Bantuan
                </Text>
              </TouchableOpacity>
            </View>

            {/* Category Chips */}
            <Text style={styles.fieldLabel}>Kategori *</Text>
            <View style={styles.catGrid}>
              {CATEGORIES.map((c) => {
                const active = formCategory === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[styles.catGridChip, active && styles.catGridChipActive]}
                    onPress={() => setFormCategory(c.key)}
                  >
                    <Text style={[styles.catGridChipText, active && styles.catGridChipTextActive]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Judul Singkat *</Text>
            <TextInput
              style={styles.input}
              value={formTitle}
              onChangeText={setFormTitle}
              placeholder={
                formType === 'NEED_HELP'
                  ? 'Contoh: Butuh donor darah golongan O / Bantuan biaya pengobatan'
                  : 'Contoh: Tersedia lowongan admin / Hibah perlengkapan bayi'
              }
            />

            <Text style={styles.fieldLabel}>Detail Kebutuhan / Bantuan *</Text>
            <TextInput
              style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]}
              value={formDesc}
              onChangeText={setFormDesc}
              multiline
              placeholder="Jelaskan secara singkat, jelas, dan jujur agar mudah diverifikasi & dibantu..."
            />

            {formCategory === 'FINANCIAL' && (
              <>
                <Text style={styles.fieldLabel}>Perkiraan Nominal Dana (Rp, opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={formTargetAmount}
                  onChangeText={setFormTargetAmount}
                  keyboardType="numeric"
                  placeholder="Contoh: 1500000"
                />
              </>
            )}

            <Text style={styles.fieldLabel}>Lokasi / Wilayah / Rayon (opsional)</Text>
            <TextInput
              style={styles.input}
              value={formLocation}
              onChangeText={setFormLocation}
              placeholder="Contoh: Bintaro / Rayon 2"
            />

            <Text style={styles.fieldLabel}>Nomor WhatsApp yang Bisa Dihubungi</Text>
            <TextInput
              style={styles.input}
              value={formContact}
              onChangeText={setFormContact}
              keyboardType="phone-pad"
              placeholder="Kosongkan untuk pakai nomor HP profil Anda"
            />

            {/* Photo Attachment */}
            <Text style={styles.fieldLabel}>Lampiran Foto (opsional, maks. 5 MB)</Text>
            {formPhotoUrl ? (
              <View style={styles.photoPreviewWrap}>
                <Image
                  source={{ uri: resolveMediaUrl(formPhotoUrl) }}
                  style={styles.photoPreview}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  style={styles.removePhotoBtn}
                  onPress={() => setFormPhotoUrl(null)}
                >
                  <Ionicons name="trash" size={14} color="#fff" />
                  <Text style={styles.removePhotoText}>Hapus Foto</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.uploadBtn}
                onPress={handlePickPhoto}
                disabled={uploadingPhoto}
              >
                {uploadingPhoto ? (
                  <ActivityIndicator size="small" color={HolyGraceColors.navySecondary} />
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={20} color={HolyGraceColors.navySecondary} />
                    <Text style={styles.uploadBtnText}>Pilih Foto Lampiran dari Galeri</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {/* Switches */}
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Tandai Mendesak (Urgent)</Text>
                <Text style={styles.switchSub}>Gunakan hanya untuk kondisi darurat (misal donor darah)</Text>
              </View>
              <Switch value={formUrgent} onValueChange={setFormUrgent} />
            </View>

            {formType === 'NEED_HELP' && (
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Sembunyikan Nama Saya (Anonim)</Text>
                  <Text style={styles.switchSub}>
                    Tampil sebagai "Jemaat Terverifikasi". Pengurus Diakonia tetap dapat melihat identitas Anda untuk verifikasi.
                  </Text>
                </View>
                <Switch value={formAnonymous} onValueChange={setFormAnonymous} />
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSubmitPost}
              disabled={submitting || uploadingPhoto}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitBtnText}>Kirim untuk Moderasi Diakonia</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      {/* RESPOND MODAL */}
      <Modal
        visible={!!respondPost}
        transparent
        animationType="fade"
        onRequestClose={() => setRespondPost(null)}
      >
        <View style={styles.overlayModal}>
          <View style={styles.respondCard}>
            <Text style={styles.respondTitle}>
              {respondPost?.type === 'NEED_HELP' ? 'Saya Ingin Membantu' : 'Saya Membutuhkan Bantuan Ini'}
            </Text>
            <Text style={styles.respondSub} numberOfLines={2}>
              {respondPost?.title}
            </Text>

            <Text style={styles.fieldLabel}>Pesan Anda *</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={respondMessage}
              onChangeText={setRespondMessage}
              multiline
              placeholder="Tuliskan bentuk bantuan atau waktu yang tersedia..."
            />

            <Text style={styles.fieldLabel}>No. WhatsApp Anda (opsional)</Text>
            <TextInput
              style={styles.input}
              value={respondPhone}
              onChangeText={setRespondPhone}
              keyboardType="phone-pad"
              placeholder="Kosongkan untuk pakai nomor profil Anda"
            />

            <View style={styles.respondActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setRespondPost(null)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sendRespondBtn, responding && { opacity: 0.6 }]}
                onPress={handleSubmitResponse}
                disabled={responding}
              >
                {responding ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.sendRespondBtnText}>Kirim Respon</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: HolyGraceColors.background },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    backgroundColor: HolyGraceColors.navyDark,
    paddingTop: Platform.OS === 'ios' ? 50 : 18,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSub: { color: '#CBD5E1', fontSize: 11, marginTop: 2 },
  createHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E11D48',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 4,
  },
  createHeaderBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: { borderBottomColor: HolyGraceColors.navySecondary },
  tabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: HolyGraceColors.navySecondary, fontWeight: '700' },
  catStripWrap: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  catStrip: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    marginRight: 6,
  },
  catChipActive: { backgroundColor: HolyGraceColors.navySecondary },
  catChipText: { fontSize: 11, fontWeight: '600', color: '#475569' },
  catChipTextActive: { color: '#fff' },
  listContent: { padding: 14, paddingBottom: 36 },
  postCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadows.sm,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  typeBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  needBadge: { backgroundColor: '#FFE4E6' },
  offerBadge: { backgroundColor: '#CCFBF1' },
  typeBadgeText: { fontSize: 11, fontWeight: '700' },
  needBadgeText: { color: '#BE123C' },
  offerBadgeText: { color: '#0F766E' },
  categoryBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  categoryBadgeText: { fontSize: 11, fontWeight: '600', color: '#4338CA' },
  urgentBadge: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  urgentBadgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  verifiedText: { fontSize: 11, fontWeight: '600', color: '#059669' },
  postTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
  postDesc: { fontSize: 13, color: '#334155', lineHeight: 19, marginBottom: 10 },
  postPhoto: { width: '100%', height: 190, borderRadius: 12, marginBottom: 10, backgroundColor: '#F1F5F9' },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 10,
  },
  amountText: { fontSize: 13, fontWeight: '700', color: '#047857' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 8,
  },
  responseCountText: { fontSize: 11, color: '#64748B', flex: 1 },
  helpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E11D48',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
  },
  helpBtnDone: { backgroundColor: '#059669' },
  helpBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  noteBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  noteLabel: { fontSize: 11, fontWeight: '700', color: '#92400E', marginBottom: 2 },
  noteText: { fontSize: 12, color: '#78350F' },
  myResponsesBox: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    marginTop: 4,
    gap: 8,
  },
  myResponsesTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  myResponseItem: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
  },
  myResponseHelper: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  myResponseMsg: { fontSize: 12, color: '#334155', marginTop: 3 },
  mediatedText: { fontSize: 11, color: '#1D4ED8', fontStyle: 'italic', marginTop: 5 },
  waBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  waBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  fulfillBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#7C3AED',
    paddingVertical: 10,
    borderRadius: 10,
  },
  fulfillBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#475569', marginTop: 10 },
  emptySub: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: 4 },
  modalContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  formScroll: { padding: 16, paddingBottom: 40 },
  infoBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  infoBannerText: { flex: 1, fontSize: 12, color: '#1E40AF', lineHeight: 17 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 10 },
  twoWayRow: { flexDirection: 'row', gap: 10 },
  twoWayBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  twoWayNeedActive: { borderColor: '#E11D48', backgroundColor: '#FFF1F2' },
  twoWayOfferActive: { borderColor: '#0D9488', backgroundColor: '#F0FDFA' },
  twoWayBtnText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catGridChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#fff',
  },
  catGridChipActive: { borderColor: HolyGraceColors.navySecondary, backgroundColor: '#EFF6FF' },
  catGridChipText: { fontSize: 12, color: '#475569', fontWeight: '500' },
  catGridChipTextActive: { color: HolyGraceColors.navySecondary, fontWeight: '700' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#94A3B8',
    borderRadius: 12,
    paddingVertical: 16,
    backgroundColor: '#fff',
  },
  uploadBtnText: { fontSize: 13, fontWeight: '600', color: HolyGraceColors.navySecondary },
  photoPreviewWrap: { position: 'relative', borderRadius: 12, overflow: 'hidden' },
  photoPreview: { width: '100%', height: 180, borderRadius: 12 },
  removePhotoBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  removePhotoText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  switchTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  switchSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  submitBtn: {
    marginTop: 20,
    backgroundColor: HolyGraceColors.navySecondary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  overlayModal: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  respondCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
  },
  respondTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  respondSub: { fontSize: 12, color: '#64748B', marginTop: 3, marginBottom: 8 },
  respondActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9' },
  cancelBtnText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  sendRespondBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: '#E11D48' },
  sendRespondBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});
