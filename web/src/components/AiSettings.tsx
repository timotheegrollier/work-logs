import { useEffect, useRef, useState } from 'react';
import type { Project } from '../lib';
import { MAX_DAILY_REQUESTS, MIN_DAILY_REQUESTS, aiUsageLabel, readDailyLimit, saveDailyLimit } from '../ai-budget';
import { readDeviceAiStatus, prepareDeviceAi, type DeviceStatus } from '../ai-device';
import { readProjectAiBrief, saveProjectAiBrief } from '../ai-context';
import { AiQuotas } from './AiQuotas';
import {
  AI_CUSTOM_MODEL,
  AI_MODELS,
  BROWSER_AI_ENDPOINT,
  BROWSER_AI_MODEL,
  DEFAULT_AI_ENDPOINT,
  DEFAULT_AI_MODEL,
  GEMINI_AI_ENDPOINT,
  GEMINI_DEFAULT_MODEL,
  GROQ_AI_ENDPOINT,
  GROQ_DEFAULT_MODEL,
  OPENROUTER_AI_ENDPOINT,
  MAX_AI_PROFILE,
  aiDailyDefault,
  isAnonymousAi,
  isBrowserAi,
  isFreeAi,
  isGoogleAiEndpoint,
  readGoogleAiConsent,
  readAiSettings,
  saveGoogleAiConsent,
  saveAiSettings,
  testAiConnection,
  type AiSettings as AiSettingsValues,
} from '../ai-suggest';

type Probe = { state: 'idle' } | { state: 'testing' } | { state: 'ok'; ms: number } | { state: 'error'; message: string };

const BUILTIN_AI_SERVICES = [
  { endpoint: DEFAULT_AI_ENDPOINT, model: DEFAULT_AI_MODEL, label: 'WorkLogs gratuit (sans clé)' },
  { endpoint: GROQ_AI_ENDPOINT, model: GROQ_DEFAULT_MODEL, label: 'Groq (clé personnelle)' },
  { endpoint: GEMINI_AI_ENDPOINT, model: GEMINI_DEFAULT_MODEL, label: 'Gemini (clé personnelle)' },
  { endpoint: BROWSER_AI_ENDPOINT, model: BROWSER_AI_MODEL, label: 'Modèle du navigateur (sur cet appareil)' },
];

const isGroq = (endpoint: string) => endpoint.trim().replace(/\/+$/, '') === GROQ_AI_ENDPOINT;

const GROQ_MODELS = [
  { id: GROQ_DEFAULT_MODEL, label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
];

function endpointOrigin(endpoint: string): string | null {
  try {
    const url = new URL(endpoint.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Réglages de l’appareil. « Tester la connexion » envoie une demande de diagnostic. */
export function AiSettings({ projects = [], projectId = null }: { projects?: Pick<Project, 'id' | 'name'>[]; projectId?: string | null }) {
  const initialProject = projects.some((project) => project.id === projectId) ? projectId ?? '' : '';
  const [form, setForm] = useState<AiSettingsValues>(readAiSettings);
  const [briefProject, setBriefProject] = useState(initialProject);
  const [projectBrief, setProjectBrief] = useState(() => readProjectAiBrief(initialProject || null));
  const anonymous = isAnonymousAi(form);
  const google = isGoogleAiEndpoint(form.endpoint);
  const groq = isGroq(form.endpoint);
  const browser = isBrowserAi(form);
  const local = browser;
  const personal = groq || google;
  const models = google ? AI_MODELS.filter((option) => option.id.startsWith('gemini-')) : groq ? GROQ_MODELS : [];
  const knownModel = models.some((option) => option.id === form.model);
  const [customModel, setCustomModel] = useState(knownModel ? '' : form.model);
  // Le texte saisi reste libre le temps de la frappe : « 2 » en route vers « 200 » n'est pas ramené à 10.
  const [dailyLimit, setDailyLimit] = useState<string | null>(null);
  const defaultDailyLimit = aiDailyDefault(form);
  const free = isFreeAi(form);
  const origin = endpointOrigin(form.endpoint);
  const openRouter = origin === endpointOrigin(OPENROUTER_AI_ENDPOINT);
  const [googleConsent, setGoogleConsent] = useState(readGoogleAiConsent);
  const [probe, setProbe] = useState<Probe>({ state: 'idle' });
  const [device, setDevice] = useState<DeviceStatus>({ state: 'unsupported' });
  const deviceSupported = device.state === 'available' || device.state === 'downloadable' || device.state === 'downloading';
  const service = BUILTIN_AI_SERVICES.find(({ endpoint }) => (
    endpoint === DEFAULT_AI_ENDPOINT && anonymous
    || endpoint === GEMINI_AI_ENDPOINT && google
    || endpoint === GROQ_AI_ENDPOINT && groq
    || endpoint === BROWSER_AI_ENDPOINT && browser
  ));
  const services = BUILTIN_AI_SERVICES.filter(({ endpoint }) =>
    endpoint !== BROWSER_AI_ENDPOINT || deviceSupported || browser);
  const [preparing, setPreparing] = useState(false);
  const currentProbe = useRef<AbortController | null>(null);
  useEffect(() => {
    let alive = true;
    void readDeviceAiStatus().then((status) => { if (alive) setDevice(status); });
    return () => {
      alive = false;
      currentProbe.current?.abort();
      currentProbe.current = null;
    };
  }, []);
  const prepareDevice = async () => {
    setPreparing(true);
    setDevice(await prepareDeviceAi());
    setPreparing(false);
  };
  const invalidateProbe = () => {
    currentProbe.current?.abort();
    currentProbe.current = null;
    setProbe({ state: 'idle' });
  };
  const setText =
    (field: 'endpoint' | 'key' | 'profile') =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      const next = { ...form, [field]: value };
      if (field === 'endpoint') {
        if (!origin || endpointOrigin(value) !== origin) next.key = '';
        if (isAnonymousAi(next)) {
          next.key = '';
          next.model = DEFAULT_AI_MODEL;
        } else if (!google && isGoogleAiEndpoint(value)) {
          next.model = GEMINI_DEFAULT_MODEL;
          setCustomModel('');
        } else if (!groq && isGroq(value)) {
          next.model = GROQ_DEFAULT_MODEL;
          setCustomModel('');
        }
      }
      if (field !== 'profile') invalidateProbe();
      setForm(next);
      saveAiSettings(next);
    };
  const selectModel = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = { ...form, model: event.target.value === AI_CUSTOM_MODEL ? customModel : event.target.value };
    invalidateProbe();
    setForm(next);
    saveAiSettings(next);
  };
  const editCustomModel = (event: React.ChangeEvent<HTMLInputElement>) => {
    setCustomModel(event.target.value);
    const next = { ...form, model: event.target.value };
    invalidateProbe();
    setForm(next);
    saveAiSettings(next);
  };
  const selectService = (endpoint: string, model: string) => {
    const next = { ...form, endpoint, model, key: '' };
    setForm(next);
    setCustomModel('');
    invalidateProbe();
    saveAiSettings(next);
  };
  const testModel = async () => {
    if (personal && !form.key.trim()) {
      setProbe({ state: 'error', message: 'Colle la clé API de ce service, puis relance le test.' });
      return;
    }
    currentProbe.current?.abort();
    const request = new AbortController();
    currentProbe.current = request;
    setProbe({ state: 'testing' });
    try {
      const ms = await testAiConnection({ ...form, signal: request.signal });
      if (currentProbe.current === request) setProbe({ state: 'ok', ms });
    } catch (error) {
      if (currentProbe.current === request) setProbe({ state: 'error', message: error instanceof Error ? error.message : String(error) });
    } finally {
      if (currentProbe.current === request) currentProbe.current = null;
    }
  };

  const idleMessage = personal && !form.key.trim() ? 'Colle ta clé API pour connecter ce service.'
    : anonymous || local || form.key.trim() ? 'Connexion non testée.'
    : device.state === 'available' ? 'Sans clé, l’IA intégrée de cet appareil répond.'
    : 'Sans clé, WorkLogs utilise la recherche locale.';

  const externalFields = <>
      <label>
        {personal ? 'Clé API personnelle' : 'Clé d’un service externe (facultative)'}
        <input aria-label="Clé IA" type="password" value={form.key} onChange={setText('key')} autoComplete="off" />
      </label>
      <p className="ai-hint">
        {form.key.trim() && 'Clé enregistrée sur cet appareil uniquement. '}
        {google && <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Créer une clé Gemini dans Google AI Studio</a>}
        {groq && <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Créer une clé gratuite dans la console Groq</a>}
        {openRouter && <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">Créer une clé OpenRouter</a>}
      </p>
      {models.length > 0 && <label>
        Modèle IA
        <select aria-label="Modèle IA" value={knownModel ? form.model : AI_CUSTOM_MODEL} onChange={selectModel}>
          {models.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          <option value={AI_CUSTOM_MODEL}>Personnalisé…</option>
        </select>
      </label>}
      {!knownModel && <label>
        Modèle personnalisé
        <input aria-label="Modèle personnalisé" value={form.model} onChange={editCustomModel} autoComplete="off" spellCheck={false} />
      </label>}
      {google && <div className="notice">
        <p><b>Avec le palier gratuit de Gemini,</b> Google peut utiliser les demandes et les réponses pour améliorer ses produits et les faire examiner. Évite les données sensibles et garde la facturation désactivée pour rester au palier gratuit.</p>
        <p>Google reçoit les demandes directement depuis l’application. La clé reste accessible dans ton navigateur. Tu peux la restreindre à l’API et aux sites autorisés dans Google Cloud.</p>
        <label className="ai-consent">
          <input
            aria-label="Accepter l’envoi à Google"
            type="checkbox"
            checked={googleConsent}
            onChange={(event) => {
              setGoogleConsent(event.target.checked);
              saveGoogleAiConsent(event.target.checked);
              invalidateProbe();
            }}
          />
          J’accepte l’envoi de mes demandes à Google et j’ai compris le risque de conserver ma clé dans le navigateur.
        </label>
      </div>}
      {free && google && <p className="ai-hint">Ce modèle est proposé au palier gratuit de Google, sous réserve des quotas et conditions en vigueur. Aucun modèle payant n’est utilisé en secours.</p>}
      {groq && <p className="ai-hint">
        Tes demandes texte sont envoyées directement à Groq.
        {free && <> Garde ton compte au palier Free, qui publie 200 000 jetons et 1 000 requêtes par jour pour chaque modèle proposé.</>}
        {' '}<a href="https://console.groq.com/settings/limits" target="_blank" rel="noreferrer">Vérifier mes limites Groq</a>
      </p>}
      {!free && <p className="notice">Avec ce modèle ou ce service, WorkLogs ne peut pas garantir la gratuité. Vérifie ses tarifs.</p>}
    </>;

  return (
    <section className="ai-settings" aria-label="Assistance IA">
      <h3>Assistance IA</h3>
      <label>
        Service IA
        <select id="worklogs-ai-service" value={service?.endpoint ?? ''} onChange={(event) => {
          const selected = services.find(({ endpoint }) => endpoint === event.target.value);
          if (selected) selectService(selected.endpoint, selected.model);
        }}>
          {services.map(({ endpoint, label }) => <option key={endpoint} value={endpoint}>{label}</option>)}
          {!service && <option value="">Service personnalisé</option>}
        </select>
      </label>
      {anonymous && <p className="ai-hint"><b>IA gratuite sans clé.</b> Aucun compte ni abonnement.
        Le service en ligne passe par le Worker WorkLogs : Groq, puis Gemini chez Google, puis Gemma 4 chez
        Cloudflare. Les quotas sont partagés. Au palier gratuit, Google peut utiliser les demandes pour améliorer
        ses produits. Évite les données sensibles.</p>}
      {personal && externalFields}
      {(browser || anonymous && deviceSupported) && <div className={'ai-device-status is-' + device.state}>
        {browser && <p><b>Modèle texte du navigateur.</b> Les réponses sont calculées sur cet appareil, sans compte ni quota de fournisseur.</p>}
        {device.state === 'available' && <p><b>✓ IA intégrée prête.</b> Elle peut répondre aux demandes de texte sur cet appareil.</p>}
        {device.state === 'downloadable' && <>
          <p>Ton navigateur peut télécharger son modèle une fois pour répondre sur cet appareil.</p>
          <button className="ghost" type="button" disabled={preparing} onClick={() => void prepareDevice()}>
            {preparing ? 'Préparation…' : 'Préparer l’IA gratuite'}
          </button>
        </>}
        {device.state === 'downloading' && <p><b>Téléchargement du modèle en cours</b> par le navigateur.</p>}
        {!deviceSupported && <p>Le modèle du navigateur est indisponible sur cet appareil. Tu peux choisir un autre service dans la liste.</p>}
      </div>}
      <div>
        <button type="button" onClick={testModel} disabled={probe.state === 'testing'}>
          Tester la connexion
        </button>
      </div>
      {probe.state === 'idle' && <p role="status">{idleMessage}</p>}
      {probe.state === 'testing' && <p role="status">Test en cours…</p>}
      {probe.state === 'ok' && <p role="status">✓ Connexion vérifiée ({(probe.ms / 1000).toFixed(1)} s)</p>}
      {probe.state === 'error' && <p role="alert">{probe.message}</p>}
      {!anonymous && !local && !personal && <p className="ai-hint">Modèle choisi : {form.key.trim()
        ? form.model || 'À renseigner'
        : device.state === 'available'
          ? 'IA intégrée de l’appareil (sans clé)'
          : 'recherche locale, sans service externe'}</p>}
      {!local && <p className="ai-hint">{aiUsageLabel(defaultDailyLimit)}</p>}
      {anonymous && <AiQuotas />}
      <label>
        Mon contexte de travail
        <textarea
          aria-label="Mon contexte de travail"
          rows={3}
          placeholder="Ex. développeur solo dans une pisciculture : suivi des bassins, devis, maintenance…"
          maxLength={MAX_AI_PROFILE}
          value={form.profile}
          onChange={setText('profile')}
        />
      </label>
      <label>
        Projet du contexte IA
        <select aria-label="Projet du contexte IA" value={briefProject} onChange={(event) => {
          setBriefProject(event.target.value);
          setProjectBrief(readProjectAiBrief(event.target.value || null));
        }}>
          <option value="">Sans projet</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <label>
        Contexte IA du projet
        <textarea
          aria-label="Contexte IA du projet"
          rows={3}
          maxLength={2000}
          placeholder="Objectif, environnement, contraintes et termes propres à ce projet…"
          value={projectBrief}
          onChange={(event) => {
            setProjectBrief(event.target.value);
            saveProjectAiBrief(briefProject || null, event.target.value);
          }}
        />
      </label>
      <p className="ai-hint">Facultatif, enregistré sur cet appareil uniquement. Pour partager un résumé avec tes autres appareils, ouvre Gérer les projets puis Contexte.</p>
      {!local && <p className="ai-hint">
        Chaque clic d’assistance envoie le titre, ton profil et le contexte (projet, consignes, résumé et extraits d’activité,
        documents locaux sélectionnés, tâches voisines, contenu de l’entrée,
        noms des pièces jointes, vocabulaire) au service configuré. Sans clic, seuls les
        éléments ajoutés au suivi IA envoient leur texte enregistré et les repères saisis pour le projet, après une pause.
        Dans le dossier partagé, « ✨ IA › Compléter » et « Mettre en page » envoient le nom,
        le dossier et le contenu du fichier ouvert.
      </p>}
      {!local && <details className="ai-advanced-settings">
        <summary>Réglages avancés</summary>
        <label>
          Endpoint IA
          <input aria-label="Endpoint IA" value={form.endpoint} onChange={setText('endpoint')} inputMode="url" autoComplete="off" spellCheck={false} />
        </label>
        {!anonymous && !personal && externalFields}
        <label>
          Plafond de requêtes IA par jour
          <input
            aria-label="Plafond de requêtes IA par jour"
            type="number"
            inputMode="numeric"
            min={MIN_DAILY_REQUESTS}
            max={MAX_DAILY_REQUESTS}
            step={1}
            value={dailyLimit ?? readDailyLimit(defaultDailyLimit)}
            onChange={(event) => {
              setDailyLimit(event.target.value);
              if (event.target.value) saveDailyLimit(Number(event.target.value));
            }}
            onBlur={() => setDailyLimit(null)}
          />
        </label>
        <p className="ai-hint">
          Le compteur porte sur cet appareil. Le service peut atteindre son propre quota avant ce plafond.
        </p>
        <div>
          <button className="ghost" type="button" onClick={() => selectService(DEFAULT_AI_ENDPOINT, DEFAULT_AI_MODEL)}>
            Restaurer les réglages gratuits
          </button>
        </div>
      </details>}
    </section>
  );
}
