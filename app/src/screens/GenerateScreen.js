import * as Sentry from '@sentry/react-native';
import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  Image, ActivityIndicator, Alert, Platform, Modal, Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { CrossIndieBanner } from '@crossindie/react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as SecureStore from 'expo-secure-store';
import { saveGenerationHistory } from '../utils/generationFeatures';
import { WebView } from 'react-native-webview';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { showInterstitial } from '../utils/appaloo';

const EXTERNAL_PROVIDERS = ['Grok', 'Gemini', 'ChatGPT Images', 'Bing Image Creator', 'Adobe Firefly', 'Leonardo AI', 'Ideogram', 'Krea', 'Canva AI', 'Playground'];import { completeDoor } from '../utils/doorProgress';

export default function GenerateScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const ratio = '3:4';
  const [queueMessage, setQueueMessage] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [localImage, setLocalImage] = useState(null);
  const [inspiration, setInspiration] = useState(null);
  const [providerPickerVisible, setProviderPickerVisible] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [browserVisible, setBrowserVisible] = useState(false);
  const [browserUrl, setBrowserUrl] = useState('');
  const [browserLoading, setBrowserLoading] = useState(true);
  const [stylePresets, setStylePresets] = useState([]);
  const [selectedStyleId, setSelectedStyleId] = useState('');

  useEffect(() => {
    if (params?.prompt) setPrompt(String(params.prompt));
    if (params?.inspirationId && params?.inspirationUrl) {
      setInspiration({
        id: String(params.inspirationId),
        url: String(params.inspirationUrl),
        title: params.inspirationTitle ? String(params.inspirationTitle) : '',
        creator: params.inspirationCreator ? String(params.inspirationCreator) : '',
        location: params.inspirationLocation ? String(params.inspirationLocation) : '',
      });
      setLocalImage({
        uri: String(params.inspirationUrl),
        name: `inspiration-${params.inspirationId}.jpg`,
        type: 'image/jpeg',
        fromInspiration: true,
      });
    }
  }, [params?.prompt, params?.inspirationId, params?.inspirationUrl]);


  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/styles');
        if (!cancelled) setStylePresets(Array.isArray(data?.items) ? data.items : []);
      } catch (_) {
        if (!cancelled) setStylePresets([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);


  const bottomPad = 72 + Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);
  const providerUrls = {
    'Grok': 'https://grok.com/imagine',
    'Gemini': 'https://gemini.google.com/app',
    'ChatGPT Images': 'https://chatgpt.com/',
    'Adobe Firefly': 'https://firefly.adobe.com/',
    'Leonardo AI': 'https://app.leonardo.ai/',
    'Ideogram': 'https://ideogram.ai/',
    'Krea': 'https://www.krea.ai/',
    'Bing Image Creator': 'https://www.bing.com/images/create',
    'Canva AI': 'https://www.canva.com/ai-image-generator/',
    'Playground': 'https://playground.com/',
  };

  const openProvider = (provider) => {
    if (!prompt.trim()) {
      setProviderPickerVisible(false);
      setError('Please enter a prompt describing the image.');
      return;
    }
    if (!user) {
      setProviderPickerVisible(false);
      router.push('/login');
      return;
    }
    setError('');
    setSelectedProvider(provider);
    setProviderPickerVisible(false);
    setBrowserLoading(true);
    setBrowserUrl(providerUrls[provider]);
    setTimeout(() => setBrowserVisible(true), 350);
  };

  const handleBrowserMessage = async (event) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data || '{}');
      if (payload.type !== 'prompt-foundry-image' || !payload.url) return;
      const imageUrl = String(payload.url);
      if (!(imageUrl.startsWith('https://') || imageUrl.startsWith('http://'))) {
        Alert.alert('Image import unavailable', 'This website returned a temporary image URL that cannot be imported directly. Try downloading the image from the website first.');
        return;
      }
      setBrowserVisible(false);
      setResult(imageUrl);
      await saveGenerationHistory(SecureStore, user?._id, { imageUrl, prompt: prompt.trim(), ratio, provider: selectedProvider });
      // Save into server gallery so Stories can offer updating the catalog prompt face.
      let savedGalleryId = null;
      let linkedPromptId = params?.promptId ? String(params.promptId) : '';
      try {
        const payload = {
          imageUrl,
          promptText: prompt.trim(),
          ratio,
          provider: selectedProvider || 'external',
        };
        if (linkedPromptId) payload.sourcePromptId = linkedPromptId;
        const saved = await api.post('/generate/save-from-url', payload);
        savedGalleryId = saved.data?.imageId || null;
        if (!linkedPromptId && saved.data?.sourcePromptId) linkedPromptId = String(saved.data.sourcePromptId);
      } catch (_) { /* gallery save is best-effort */ }
      if (inspiration?.id) {
        api.post(`/travel-memories/${inspiration.id}/inspire`, { generatedImageUrl: imageUrl, prompt: prompt.trim(), ratio }).catch(() => {});
      }
      if (params?.door && params?.task && user?._id && prompt.includes(String(params.task))) {
        const done = await completeDoor(user._id, Number(params.door)).catch(() => null);
        if (done) setQueueMessage(`Door ${params.door} task complete!`);
      }
      showInterstitial().catch(() => {});
      const sourcePromptId = linkedPromptId || '';
      const afterPhonePrompt = () => {
        Alert.alert(
          'Save to mobile Gallery?',
          'Also save this image to your phone photos?',
          [
            { text: 'No', style: 'cancel' },
            { text: 'Yes, Save', onPress: () => saveImageToPhone(imageUrl) },
          ]
        );
      };
      if (sourcePromptId && savedGalleryId) {
        Alert.alert(
          'Make this the public prompt image?',
          'Do you want to use this image as the main face for this prompt in the public gallery? Your personal gallery copy will disappear after 24 hours; the prompt keeps this image.',
          [
            {
              text: 'No',
              style: 'cancel',
              onPress: afterPhonePrompt,
            },
            {
              text: 'Yes, make public',
              onPress: async () => {
                try {
                  await api.post(`/prompts/${sourcePromptId}/community-face`, { imageUrl });
                  Alert.alert(
                    'Public image updated',
                    'This image is now the main face for the prompt. Your personal gallery copy will expire in 24 hours.',
                    [{ text: 'OK', onPress: afterPhonePrompt }]
                  );
                } catch (err) {
                  Alert.alert(
                    'Could not update public image',
                    err.response?.data?.message || err.message || 'Try again later.',
                    [{ text: 'OK', onPress: afterPhonePrompt }]
                  );
                }
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Saved to Prompt Foundry Gallery',
          savedGalleryId
            ? 'Image is in your Prompt Foundry Gallery. Open a catalog prompt first if you want to set a public face.'
            : 'The generated image is ready.',
          [
            { text: 'OK', style: 'cancel' },
            { text: 'Save to phone', onPress: () => saveImageToPhone(imageUrl) },
          ]
        );
      }
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert('Import failed', 'Could not read the selected image from the generator page.');
    }
  };

  const shareResult = async (imageUrl) => {
    try {
      const idLine = user?.profileId ? `\nBy @${user.profileId} on Prompt Foundry` : '\nMade with Prompt Foundry';
      await Share.share({ message: `${imageUrl}${idLine}`, url: imageUrl });
    } catch (e) { Alert.alert('Could not share', e.message); }
  };

  const saveImageToPhone = async (imageUrl) => {
    try {
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission required', 'Allow photo access to save the generated image to your mobile Gallery.');
        return;
      }
      const ext = /\.png(?:$|\?)/i.test(imageUrl) ? 'png' : 'jpg';
      const target = (FileSystem.cacheDirectory || FileSystem.documentDirectory) + `prompt-foundry-${Date.now()}.${ext}`;
      const downloaded = await FileSystem.downloadAsync(imageUrl, target);
      const asset = await MediaLibrary.createAssetAsync(downloaded.uri);
      setResult(downloaded.uri);
      Alert.alert('Saved', 'Image saved successfully to your mobile Gallery.');
      return asset;
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert('Could not save image', e.message || 'Please download the image from the website and try again.');
    }
  };

  const promptInjection = `(function(){
    var promptText = ${JSON.stringify(prompt)};
    function fillPrompt(){
      if(!promptText) return;
      var fields = Array.from(document.querySelectorAll('textarea,input,[contenteditable="true"],[role="textbox"]'));
      var field = fields.find(function(el){
        var hint = ((el.getAttribute('placeholder')||'')+' '+(el.getAttribute('aria-label')||'')+' '+(el.getAttribute('data-placeholder')||'')).toLowerCase();
        return el.isContentEditable || el.tagName==='TEXTAREA' || /prompt|message|describe|ask|image/.test(hint);
      });
      if(!field) return;
      try {
        if(field.isContentEditable){field.focus();field.textContent=promptText;}
        else {var proto=field.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;var setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;if(setter)setter.call(field,promptText);else field.value=promptText;field.focus();}
        field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
      } catch(e){}
    }
    setTimeout(fillPrompt,900);setTimeout(fillPrompt,2200);setTimeout(fillPrompt,4200);
    var fillAttempts=0;var fillRetry=setInterval(function(){fillPrompt();fillAttempts+=1;if(fillAttempts>=30)clearInterval(fillRetry);},2000);
    function addImportButton(){
      if(!document.body || document.getElementById('pf-import-image')) return;
      var btn=document.createElement('button');btn.id='pf-import-image';btn.textContent='Use generated image in Prompt Foundry';
      btn.style='position:fixed;z-index:2147483647;bottom:18px;left:5%;width:90%;padding:15px;border:0;border-radius:14px;background:#C9CED4;color:#0E1114;font-weight:700;font-size:14px;box-shadow:0 4px 18px #0008';
      btn.onclick=function(){
        var imgs=Array.from(document.images).filter(function(im){var r=im.getBoundingClientRect();return im.src && r.width>180 && r.height>180 && r.bottom>0 && r.top<innerHeight;});
        imgs.sort(function(a,b){return (b.naturalWidth*b.naturalHeight)-(a.naturalWidth*a.naturalHeight);});
        if(!imgs.length){alert('No visible generated image found.');return;}
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'prompt-foundry-image',url:imgs[0].currentSrc||imgs[0].src}));
      };
      document.body.appendChild(btn);
    }
    setTimeout(addImportButton,1500);setTimeout(addImportButton,3500);
    true;
  })();`;


  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permission needed', 'Gallery access required to select a reference image.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      setLocalImage({ uri: a.uri, name: a.fileName || `reference-${Date.now()}.jpg`, type: a.mimeType || 'image/jpeg' });
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permission needed', 'Camera access required.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      setLocalImage({ uri: a.uri, name: a.fileName || `camera-${Date.now()}.jpg`, type: a.mimeType || 'image/jpeg' });
    }
  };

  // The generator list always opens; prompt and login are checked when a generator is chosen.
  const handleGenerate = () => {
    setError('');
    setProviderPickerVisible(true);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Generate</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity style={styles.galleryLink} onPress={() => router.push('/generation-history')}>
            <Ionicons name="time-outline" size={17} color={COLORS.primary} />
            <Text style={styles.galleryLinkText}>History</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.galleryLink} onPress={() => router.push('/gallery')}>
            <Ionicons name="images-outline" size={17} color={COLORS.primary} />
            <Text style={styles.galleryLinkText}>Gallery</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: bottomPad }} keyboardShouldPersistTaps="handled">
        {inspiration && (
          <View style={styles.inspireBanner}>
            <Text style={styles.inspireTitle}>Inspired by Travel Memory</Text>
            <Text style={styles.inspireMeta}>📸 @{inspiration.creator || 'creator'}{inspiration.location ? ` · 📍 ${inspiration.location}` : ''}</Text>
            {!!inspiration.title && <Text style={styles.inspireMeta}>{inspiration.title}</Text>}
            <TouchableOpacity onPress={() => { setInspiration(null); if (localImage?.fromInspiration) setLocalImage(null); }}>
              <Text style={styles.clearPrompt}>Clear inspiration</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.label}>Reference image (optional)</Text>
        {!localImage ? (
          <View style={styles.uploadRow}>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickImage}>
              <Ionicons name="images-outline" size={22} color={COLORS.primary} /><Text style={styles.uploadBtnText}>Choose image</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.uploadBtn} onPress={takePhoto}>
              <Ionicons name="camera-outline" size={22} color={COLORS.primary} /><Text style={styles.uploadBtnText}>Camera</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.previewWrap}>
            <Image source={{ uri: localImage.uri }} style={styles.previewImg} />
            <TouchableOpacity style={styles.removeImg} onPress={() => setLocalImage(null)}>
              <Ionicons name="close-circle" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.label}>Prompt</Text>
        <TextInput
          style={styles.input}
          multiline
          numberOfLines={5}
          placeholder="Describe the image you want to create…"
          placeholderTextColor={COLORS.placeholder}
          value={prompt}
          onChangeText={setPrompt}
          textAlignVertical="top"
        />


        {stylePresets.length > 0 && (
          <>
            <Text style={styles.label}>Style presets (optional)</Text>
            <Text style={styles.styleHint}>Adds style keywords to your prompt for the AI generator. Updated by the team as trends change.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
              {stylePresets.map((style) => {
                const active = selectedStyleId === String(style._id);
                return (
                  <TouchableOpacity
                    key={String(style._id)}
                    style={[styles.ratioChip, active && styles.ratioActive]}
                    onPress={() => {
                      const id = String(style._id);
                      if (active) {
                        setSelectedStyleId('');
                        setPrompt((current) => {
                          const cleaned = style.suffix ? current.replace(style.suffix, '').trim() : current;
                          return cleaned;
                        });
                        return;
                      }
                      setPrompt((current) => {
                        const prev = stylePresets.find((s) => String(s._id) === selectedStyleId);
                        const cleaned = prev?.suffix ? current.replace(prev.suffix, '').trim() : current;
                        return [cleaned, style.suffix].filter(Boolean).join(' ');
                      });
                      setSelectedStyleId(id);
                    }}
                  >
                    <Text style={[styles.ratioText, active && styles.ratioTextActive]}>{style.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        {!!queueMessage && <Text style={styles.queueMessage}>{queueMessage}</Text>}
        <TouchableOpacity style={styles.genBtn} onPress={handleGenerate}>
          <Ionicons name="sparkles" size={18} color={COLORS.onPrimary} />
          <Text style={styles.genBtnText}>Generate image</Text>
        </TouchableOpacity>
        {!user && <TouchableOpacity onPress={() => router.push('/login')}><Text style={styles.loginHint}>Login required to generate</Text></TouchableOpacity>}

        {result && (
          <View style={styles.resultWrap}>
            <Text style={styles.resultTitle}>Your generated image</Text>
            <Image source={{ uri: result }} style={styles.resultImg} resizeMode="contain" />
            <TouchableOpacity style={styles.shareBtn} onPress={() => shareResult(result)}>
              <Text style={styles.shareBtnText}>Share image</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.gallerySaveBtn} onPress={() => router.replace('/gallery')}>
              <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.onPrimary} />
              <Text style={styles.genBtnText}>Open Gallery</Text>
            </TouchableOpacity>
          </View>
        )}
        <Modal visible={providerPickerVisible} transparent animationType="slide" onRequestClose={() => setProviderPickerVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.providerSheet}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Choose AI Generator</Text>
                  <Text style={styles.modalSubtitle}>Tap a generator to create your image.</Text>
                </View>
                <TouchableOpacity onPress={() => setProviderPickerVisible(false)} style={styles.modalClose}>
                  <Ionicons name="close" size={22} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 440 }}>
                {EXTERNAL_PROVIDERS.map((provider) => (
                  <TouchableOpacity key={provider} style={styles.providerOptionAvailable} onPress={() => openProvider(provider)} accessibilityRole="button">
                    <View style={styles.optionIconAvailable}><Ionicons name="globe-outline" size={19} color={COLORS.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionTitleAvailable}>{provider}</Text>
                      <Text style={styles.optionSub}>Opens inside Prompt Foundry · Login to generate</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={COLORS.primary} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={styles.providerFootnote}>External generators open inside this app. Sign in on their website, review the prompt, then use the bottom import button on the page to bring an image back.</Text>
            </View>
          </View>
        </Modal>

        <Modal visible={browserVisible} animationType="slide" onRequestClose={() => setBrowserVisible(false)}>
          <View style={[styles.browserContainer, { paddingTop: insets.top }]}>
            <View style={styles.browserHeader}>
              <TouchableOpacity onPress={() => setBrowserVisible(false)} style={styles.browserIconButton}>
                <Ionicons name="close" size={23} color={COLORS.text} />
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={styles.browserTitle}>{selectedProvider}</Text>
                <Text style={styles.browserSubtitle}>In-app generator browser</Text>
              </View>
              <TouchableOpacity onPress={() => Clipboard.setStringAsync(prompt)} style={styles.copyPromptButton}>
                <Ionicons name="copy-outline" size={16} color={COLORS.onPrimary} />
                <Text style={styles.copyPromptText}>Copy prompt</Text>
              </TouchableOpacity>
            </View>
            {browserLoading && <View style={styles.browserLoading}><ActivityIndicator color={COLORS.primary} /><Text style={styles.optionSub}>Opening generator…</Text></View>}
            <WebView
              source={{ uri: browserUrl }}
              style={styles.webView}
              onLoadEnd={() => setBrowserLoading(false)}
              onMessage={handleBrowserMessage}
              injectedJavaScript={promptInjection}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              allowsBackForwardNavigationGestures
              setSupportMultipleWindows={false}
              originWhitelist={['http://*', 'https://*']}
            />
            <View style={styles.browserFooter}>
              <Text style={styles.browserFooterText}>Prompt is prefilled when the site allows it. Otherwise tap Copy prompt and paste it in the generator.</Text>
              <TouchableOpacity onPress={() => Clipboard.setStringAsync(prompt)}><Text style={styles.browserFooterAction}>Copy prompt</Text></TouchableOpacity>
            </View>
          </View>
        </Modal>

        <View style={{ alignItems: 'center', marginTop: 20, marginBottom: 12 }}>
          <CrossIndieBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  galleryLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: COLORS.card },
  galleryLinkText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  inspireBanner: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.primary, padding: 12, marginBottom: 16 },
  inspireTitle: { color: COLORS.primary, fontWeight: '700', fontSize: 13, marginBottom: 4 },
  inspireMeta: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  styleHint: { color: COLORS.muted, fontSize: 11, marginTop: -6, marginBottom: 8, lineHeight: 16 },
  label: { color: COLORS.muted, fontSize: 12, fontWeight: '700', marginBottom: 8, marginTop: 5, letterSpacing: 0.5, textTransform: 'uppercase' },
  uploadRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  uploadBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed', borderRadius: 14, paddingVertical: 18 },
  uploadBtnText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },
  previewWrap: { marginBottom: 16, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  previewImg: { width: '100%', height: 200 },
  removeImg: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14 },
  input: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 14, color: COLORS.text, fontSize: 15, minHeight: 120, marginBottom: 14 },
  clearPrompt: { color: COLORS.primary, fontSize: 13, fontWeight: '600', marginTop: 8 },
  ratioRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  ratioChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  ratioActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  ratioText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  ratioTextActive: { color: COLORS.onPrimary },
  errorBox: { backgroundColor: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.35)', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  errorText: { color: COLORS.danger, fontSize: 13 },
  queueMessage: { color: COLORS.text, fontSize: 12, lineHeight: 18, marginBottom: 12, textAlign: 'center' },
  genBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 28, paddingVertical: 16, marginBottom: 12 },
  genBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 15 },
  loginHint: { textAlign: 'center', color: COLORS.primary, marginBottom: 16, fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-end' },
  providerSheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 28, borderWidth: 1, borderColor: COLORS.border },
  modalHandle: { alignSelf: 'center', width: 46, height: 4, borderRadius: 3, backgroundColor: COLORS.muted, opacity: 0.6, marginBottom: 18 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  modalTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  modalSubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  modalClose: { padding: 7, borderRadius: 20, backgroundColor: COLORS.card },
  providerOptionAvailable: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, marginBottom: 9 },
  optionIconAvailable: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cardStrong },
  optionTitleAvailable: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  optionSub: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  confirmProviderBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 28, paddingVertical: 15, marginTop: 12 },
  providerFootnote: { color: COLORS.muted, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 10 },
  connectButton: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10, backgroundColor: COLORS.primary },
  connectButtonText: { color: COLORS.onPrimary, fontSize: 10, fontWeight: '800' },
  browserContainer: { flex: 1, backgroundColor: COLORS.card },
  browserHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  browserIconButton: { padding: 8, borderRadius: 10, backgroundColor: COLORS.card },
  browserTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  browserSubtitle: { color: COLORS.muted, fontSize: 10, marginTop: 2 },
  copyPromptButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9 },
  copyPromptText: { color: COLORS.onPrimary, fontSize: 11, fontWeight: '700' },
  browserLoading: { position: 'absolute', zIndex: 2, top: 90, alignSelf: 'center', alignItems: 'center', gap: 8 },
  webView: { flex: 1, backgroundColor: COLORS.card },
  browserFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: COLORS.cardStrong },
  browserFooterText: { flex: 1, color: COLORS.muted, fontSize: 9, lineHeight: 13 },
  browserFooterAction: { color: COLORS.primary, fontWeight: '800', fontSize: 11 },
  resultWrap: { marginTop: 8 },
  resultTitle: { color: COLORS.text, fontWeight: '700', fontSize: 16, marginBottom: 8 },
  shareBtn: { marginTop: 10, backgroundColor: COLORS.primary, borderRadius: 12, padding: 12, alignItems: 'center' },
  shareBtnText: { color: COLORS.onPrimary, fontWeight: '800' },
  resultImg: { width: '100%', height: 360, borderRadius: 14, backgroundColor: COLORS.card },
  gallerySaveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, marginTop: 12 },
});
