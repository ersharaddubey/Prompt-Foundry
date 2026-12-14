import * as Sentry from '@sentry/react-native';
import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  Image, ActivityIndicator, Alert, Platform, Modal,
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
import { STYLE_PRESETS, saveGenerationHistory } from '../utils/generationFeatures';
import { WebView } from 'react-native-webview';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { showInterstitial } from '../utils/appaloo';

const RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function GenerateScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('');
  const [ratio, setRatio] = useState('3:4');
  const [generating, setGenerating] = useState(false);
  const [queueMessage, setQueueMessage] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [localImage, setLocalImage] = useState(null);
  const [inspiration, setInspiration] = useState(null);
  const [providerPickerVisible, setProviderPickerVisible] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('AI Horde');
  const [browserVisible, setBrowserVisible] = useState(false);
  const [browserUrl, setBrowserUrl] = useState('');
  const [browserLoading, setBrowserLoading] = useState(true);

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
    setSelectedProvider(provider);
    setProviderPickerVisible(false);
    if (provider === 'AI Horde') return runGeneration();
    setBrowserLoading(true);
    setBrowserUrl(providerUrls[provider]);
    setBrowserVisible(true);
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
      Alert.alert(
        'Save to mobile Gallery?',
        'The generated image is ready. Do you want to save it to your phone Gallery?',
        [
          { text: 'No', style: 'cancel' },
          { text: 'Yes, Save', onPress: () => saveImageToPhone(imageUrl) },
        ]
      );
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert('Import failed', 'Could not read the selected image from the generator page.');
    }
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
      btn.style='position:fixed;z-index:2147483647;bottom:18px;left:5%;width:90%;padding:15px;border:0;border-radius:14px;background:#111111;color:white;font-weight:700;font-size:14px;box-shadow:0 4px 18px #0008';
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

  const handleGenerate = () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt describing the image.');
      return;
    }
    if (!user) {
      router.push('/login');
      return;
    }
    setError('');
    setProviderPickerVisible(true);
  };

  const runGeneration = async () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt describing the image.');
      return;
    }
    if (!user) {
      router.push('/login');
      return;
    }
    setGenerating(true);
    setError('');
    setResult(null);
    setQueueMessage('Submitting your request to the free community generator…');
    try {
      Sentry.addBreadcrumb({ category: 'generate', message: 'AI Horde generation started' });
      const body = new FormData();
      body.append('prompt', prompt.trim());
      body.append('ratio', ratio);
      if (localImage?.uri && /^https:\/\//i.test(localImage.uri)) {
        body.append('sourceImageUrl', localImage.uri);
      } else if (localImage?.uri) {
        body.append('image', {
          uri: localImage.uri,
          name: localImage.name || 'reference.jpg',
          type: localImage.type || 'image/jpeg',
        });
      }
      const submitted = await api.post('/generate/ai-horde', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });
      const jobId = submitted.data?.jobId;
      if (!jobId) throw new Error(submitted.data?.message || 'The generator did not return a job ID.');

      let completed = false;
      for (let attempt = 0; attempt < 175; attempt += 1) {
        await sleep(3000);
        const status = await api.get(`/generate/ai-horde/${jobId}`, { timeout: 30000 });
        if (status.data?.status === 'success' && status.data?.imageUrl) {
          setResult(status.data.imageUrl);
          await saveGenerationHistory(SecureStore, user?._id, { imageUrl: status.data.imageUrl, prompt: prompt.trim(), ratio, provider: 'AI Horde' });
          setQueueMessage('Image generated and saved to your Prompt Foundry Gallery.');
          completed = true;
          if (inspiration?.id) {
            api.post(`/travel-memories/${inspiration.id}/inspire`, {
              generatedImageUrl: status.data.imageUrl, prompt: prompt.trim(), ratio,
            }).catch(() => {});
          }
          showInterstitial().catch(() => {});
          break;
        }
        const pos = status.data?.queuePosition;
        setQueueMessage(pos == null
          ? 'Your image is processing in the free community queue…'
          : `Waiting in the free community queue · position ${pos}`);
      }
      if (!completed) throw new Error('Generation is taking longer than expected. Open Gallery later; the job may still complete.');
    } catch (err) {
      Sentry.captureException(err);
      setError(err.response?.data?.message || err.message || 'Image generation failed.');
      setQueueMessage('');
    } finally {
      setGenerating(false);
    }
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
        <View style={styles.providerCard}>
          <View style={styles.providerIcon}><Ionicons name="sparkles" size={20} color={COLORS.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.providerTitle}>Free Community Image Generator</Text>
            <Text style={styles.providerSub}>AI Horde · free community-powered generation</Text>
          </View>
          <View style={styles.freeTag}><Text style={styles.freeTagText}>FREE</Text></View>
        </View>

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
          placeholderTextColor={COLORS.muted}
          value={prompt}
          onChangeText={setPrompt}
          textAlignVertical="top"
        />
        <Text style={styles.label}>Style presets</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
          {STYLE_PRESETS.map((style) => (
            <TouchableOpacity key={style.id} style={[styles.ratioChip, selectedStyle === style.id && styles.ratioActive]} onPress={() => {
              setSelectedStyle(style.id);
              setPrompt((current) => {
                const previous = STYLE_PRESETS.find((item) => item.id === selectedStyle);
                const cleaned = previous?.suffix ? current.replace(previous.suffix, '').trim() : current;
                return [cleaned, style.suffix].filter(Boolean).join(' ');
              });
            }}>
              <Text style={[styles.ratioText, selectedStyle === style.id && styles.ratioTextActive]}>{style.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <Text style={styles.label}>Aspect ratio</Text>
        <View style={styles.ratioRow}>
          {RATIOS.map((item) => (
            <TouchableOpacity key={item} style={[styles.ratioChip, ratio === item && styles.ratioActive]} onPress={() => setRatio(item)}>
              <Text style={[styles.ratioText, ratio === item && styles.ratioTextActive]}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        {!!queueMessage && <Text style={styles.queueMessage}>{queueMessage}</Text>}
        <TouchableOpacity style={[styles.genBtn, generating && { opacity: 0.7 }]} onPress={handleGenerate} disabled={generating}>
          {generating ? <ActivityIndicator color="#fff" /> : <Ionicons name="sparkles" size={18} color="#fff" />}
          <Text style={styles.genBtnText}>{generating ? 'Generating…' : 'Generate image'}</Text>
        </TouchableOpacity>
        {!user && <TouchableOpacity onPress={() => router.push('/login')}><Text style={styles.loginHint}>Login required to generate</Text></TouchableOpacity>}

        {result && (
          <View style={styles.resultWrap}>
            <Text style={styles.resultTitle}>Your generated image</Text>
            <Image source={{ uri: result }} style={styles.resultImg} resizeMode="contain" />
            <TouchableOpacity style={styles.gallerySaveBtn} onPress={() => router.replace('/gallery')}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              <Text style={styles.genBtnText}>Saved · Open Gallery</Text>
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
                  <Text style={styles.modalSubtitle}>Select the AI provider for your image.</Text>
                </View>
                <TouchableOpacity onPress={() => setProviderPickerVisible(false)} style={styles.modalClose}>
                  <Ionicons name="close" size={22} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 390 }}>
                <TouchableOpacity style={styles.providerOptionActive} onPress={() => setSelectedProvider('AI Horde')}>
                  <View style={styles.optionIcon}><Ionicons name="sparkles" size={20} color={COLORS.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionTitle}>AI Horde</Text>
                    <Text style={styles.optionSub}>Free community-powered image generation</Text>
                    <Text style={styles.optionStatus}>AVAILABLE · FREE</Text>
                  </View>
                  <Ionicons name={selectedProvider === 'AI Horde' ? 'radio-button-on' : 'radio-button-off'} size={21} color={COLORS.primary} />
                </TouchableOpacity>
                {['Grok', 'Gemini', 'ChatGPT Images', 'Bing Image Creator', 'Adobe Firefly', 'Leonardo AI', 'Ideogram', 'Krea', 'Canva AI', 'Playground'].map((provider) => (
                  <View key={provider} style={styles.providerOptionAvailable}>
                    <View style={styles.optionIconAvailable}><Ionicons name="globe-outline" size={19} color={COLORS.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionTitleAvailable}>{provider}</Text>
                      <Text style={styles.optionSub}>Open inside Prompt Foundry · Login to generate</Text>
                    </View>
                    <TouchableOpacity style={styles.connectButton} onPress={() => openProvider(provider)}>
                      <Text style={styles.connectButtonText}>Login & Open</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
              <TouchableOpacity style={styles.confirmProviderBtn} onPress={() => openProvider(selectedProvider)}>
                <Ionicons name="sparkles" size={18} color="#fff" />
                <Text style={styles.genBtnText}>Continue with {selectedProvider}</Text>
              </TouchableOpacity>
              <Text style={styles.providerFootnote}>External generators open inside this app. Sign in on their website, review the copied prompt, then use the bottom import button on the page to bring an image back.</Text>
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
                <Ionicons name="copy-outline" size={16} color="#fff" />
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
              setSupportMultipleWindows
              onOpenWindow={(event) => {
                const targetUrl = event.nativeEvent?.targetUrl;
                if (typeof targetUrl === 'string' && (targetUrl.startsWith('https://') || targetUrl.startsWith('http://'))) {
                  setBrowserLoading(true);
                  setBrowserUrl(targetUrl);
                }
              }}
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
  providerCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, marginBottom: 18 },
  providerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,148,136,0.15)' },
  providerTitle: { color: COLORS.text, fontWeight: '700', fontSize: 14 },
  providerSub: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  freeTag: { backgroundColor: 'rgba(74,222,128,0.14)', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  freeTagText: { color: COLORS.success, fontSize: 10, fontWeight: '800' },
  inspireBanner: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.primary, padding: 12, marginBottom: 16 },
  inspireTitle: { color: COLORS.primary, fontWeight: '700', fontSize: 13, marginBottom: 4 },
  inspireMeta: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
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
  ratioText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  ratioTextActive: { color: '#fff' },
  errorBox: { backgroundColor: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.35)', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  errorText: { color: COLORS.danger, fontSize: 13 },
  queueMessage: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginBottom: 12, textAlign: 'center' },
  genBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#111111', borderRadius: 28, paddingVertical: 16, marginBottom: 12 },
  genBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loginHint: { textAlign: 'center', color: COLORS.primary, marginBottom: 16, fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-end' },
  providerSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 28, borderWidth: 1, borderColor: COLORS.border },
  modalHandle: { alignSelf: 'center', width: 46, height: 4, borderRadius: 3, backgroundColor: COLORS.muted, opacity: 0.6, marginBottom: 18 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  modalTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  modalSubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  modalClose: { padding: 7, borderRadius: 20, backgroundColor: COLORS.card },
  providerOptionActive: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: 'rgba(13,148,136,0.12)', marginBottom: 9 },
  providerOptionDisabled: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, marginBottom: 9, opacity: 0.72 },
  optionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,148,136,0.16)' },
  optionIconDisabled: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  optionTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  optionTitleDisabled: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  optionSub: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  optionStatus: { color: COLORS.success, fontSize: 9, fontWeight: '800', marginTop: 5 },
  comingSoon: { color: COLORS.muted, fontSize: 8, fontWeight: '800' },
  confirmProviderBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#111111', borderRadius: 28, paddingVertical: 15, marginTop: 12 },
  providerFootnote: { color: COLORS.muted, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 10 },
  connectButton: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10, backgroundColor: COLORS.primary },
  connectButtonText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  browserContainer: { flex: 1, backgroundColor: '#FFFFFF' },
  browserHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  browserIconButton: { padding: 8, borderRadius: 10, backgroundColor: COLORS.card },
  browserTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  browserSubtitle: { color: COLORS.muted, fontSize: 10, marginTop: 2 },
  copyPromptButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9 },
  copyPromptText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  browserLoading: { position: 'absolute', zIndex: 2, top: 90, alignSelf: 'center', alignItems: 'center', gap: 8 },
  webView: { flex: 1, backgroundColor: '#fff' },
  browserFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#F4F4F4' },
  browserFooterText: { flex: 1, color: COLORS.muted, fontSize: 9, lineHeight: 13 },
  browserFooterAction: { color: COLORS.primary, fontWeight: '800', fontSize: 11 },
  resultWrap: { marginTop: 8 },
  resultTitle: { color: COLORS.text, fontWeight: '700', fontSize: 16, marginBottom: 8 },
  resultImg: { width: '100%', height: 360, borderRadius: 14, backgroundColor: COLORS.card },
  gallerySaveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, marginTop: 12 },
});
