export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Clé API Gemini manquante sur le serveur.' });
  }

  try {
    const { enonce, texte, imageBase64, mimeType, niveau } = req.body || {};

    if (!texte && !imageBase64) {
      return res.status(400).json({ error: 'Ajoute une photo ou recopie ton brouillon.' });
    }

    const prompt = `Tu es un professeur de mathématiques bienveillant et rigoureux (niveau ${niveau || '3e / Brevet'}, France). Corrige le brouillon d’un élève.
Énoncé : ${enonce || '(non fourni : déduis-le du brouillon si possible)'}
Brouillon en texte : ${texte || '(aucun, lire la photo jointe)'}

MÉTHODE DE LECTURE OBLIGATOIRE (AVANT TOUTE CORRECTION) :
1. Si une photo est jointe, lis l’écriture manuscrite de haut en bas, ligne par ligne, SANS deviner ni corriger automatiquement les erreurs de l’élève.
2. Remplis d’abord "transcription" avec chaque ligne exactement telle qu’elle est écrite (garde les fautes de signe, les ratures barrées si utiles en le précisant, les fractions a/b, les exposants).
3. S’il y a un chiffre, un signe (+ ou −), un exposant ou un mot douteux, indique-le précisément dans "incertitudes". Sinon mets [].
4. Si une étape clé est vraiment illisible, coupée ou floue, mets "lisible":false et explique ce qu’il faut reprendre en photo dans "resume".
5. Corrige uniquement à partir de ta "transcription" exacte.

Réponds UNIQUEMENT par un objet JSON valide de cette forme :
{
  "lisible": true,
  "transcription": ["ligne 1 lue", "ligne 2 lue"],
  "incertitudes": [],
  "resume": "bilan en une phrase",
  "juste": ["ce qui est correct"],
  "erreurs": [{"ligne": "la ligne concernée", "type": "calcul|méthode|énoncé|rédaction", "quoi": "ce qui ne va pas, court", "indice": "un indice qui guide sans donner la réponse"}],
  "points": {"obtenus": 0, "sur": 0, "detail": "justification brève selon un barème officiel"},
  "etapes": ["correction guidée pas à pas"],
  "simple": "explication en 3 ou 4 phrases simples sans jargon",
  "jumeau": {"enonce": "même notion, nouveaux nombres", "indice": "un indice", "solution": "solution rédigée"}
}`;

    const parts = [{ text: prompt }];
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: mimeType || 'image/jpeg',
          data: imageBase64,
        },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Erreur API Gemini', details: errText });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return res.status(502).json({ error: 'Réponse vide reçue de Gemini.' });
    }

    const parsed = JSON.parse(rawText);
    return res.status(200).json(parsed);
  } catch (error) {
    return res.status(500).json({ error: 'Erreur interne du serveur', message: error.message });
  }
}
