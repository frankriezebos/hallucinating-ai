// Tiny i18n layer. English is the source language: every visible string is looked up by its English text,
// so a language is just a dictionary (exact strings) plus a few patterns (strings with names or numbers in them).
// A MutationObserver translates text and attributes as they appear, so all code keeps writing English.
(() => {
  const LANGUAGES = { en: { name: 'English', ai: 'English' }, nl: { name: 'Nederlands', ai: 'Dutch' } };
  const storeKey = 'daydream-lang';

  const nl = {
    exact: {
      'Daydream home': 'Daydream startpagina', 'WORKSPACES': 'WERKRUIMTES', 'New workspace': 'Nieuwe werkruimte', 'Workspaces': 'Werkruimtes',
      'My desktop': 'Mijn bureaublad', 'MY DESKTOP': 'MIJN BUREAUBLAD', 'MY APPS': 'MIJN APPS', 'MAKE IT YOURS': 'MAAK HET JOUW EIGEN',
      'Workspace': 'Werkruimte', 'Workspace name': 'Naam van werkruimte',
      'A tiny corner of the internet. Mostly empty. Mostly yours.': 'Een klein hoekje van het internet. Grotendeels leeg. Grotendeels van jou.',
      'any look: pink, ocean, regret…': 'elke look: roze, oceaan, spijt…', 'Change the look of the website': 'Verander de look van de website', 'Change look': 'Look aanpassen',
      'Original': 'Origineel', 'Blue': 'Blauw', 'Matrix': 'Matrix', 'XP': 'XP', '98': '98',
      'Made for curiosity.': 'Gemaakt voor nieuwsgierigheid.', 'Type it. Hope for the best. Usually works.': 'Typ het. Hoop op het beste. Werkt meestal.',
      'Set up AI': 'AI instellen', 'Google Search is unavailable for your Gemini key right now (quota reached or not included in the free plan). Live info such as news may be missing.': 'Google Zoeken is nu niet beschikbaar voor je Gemini-sleutel (quotum bereikt of niet inbegrepen in het gratis abonnement). Actuele info zoals nieuws kan ontbreken.', 'Settings': 'Instellingen', 'AI settings': 'AI-instellingen', 'Change the AI provider or model': 'Wijzig de AI-aanbieder of het model',
      'Still running. Remarkable.': 'Draait nog. Opmerkelijk.', 'Your workspace': 'Jouw werkruimte',
      'A PERSONAL CORNER OF THE INTERNET. IT IS NOT LARGE.': 'EEN PERSOONLIJK HOEKJE VAN HET INTERNET. HET IS NIET GROOT.',
      'NOTHING IS ON FIRE': 'ER STAAT NIETS IN DE FIK', 'A SMALL SPACE FOR MODERATE IDEAS': 'EEN KLEINE RUIMTE VOOR MATIGE IDEEËN',
      'Make yourself': 'Maak het jezelf', 'at home.': 'gemakkelijk.',
      'Your desktop can be anything you imagine, within reason.': 'Je bureaublad kan alles zijn wat je bedenkt, binnen redelijke grenzen.',
      'Type something. The computer will try its best.': 'Typ iets. De computer doet zijn best.',
      'We don\'t store your data anywhere. We don\'t log it either. This is a free, open source website made with AI.': 'Wij slaan je gegevens nergens op. Ook loggen wij je data niet. Dit is een gratis en open source website gemaakt met AI.',
      'No ads · no trackers · no cookies · no database · no logs · no annoying popups': 'Geen advertenties · geen trackers · geen cookies · geen database · geen logs · geen irritante pop-ups',
      'Daydream shows no ads, runs no trackers and has no cookie banners. Your data is not stored in a database or logged.': 'Daydream toont geen advertenties, gebruikt geen trackers en heeft geen cookiebanners. Je gegevens worden niet in een database opgeslagen of gelogd.',
      'Daydream shows no ads, runs no trackers and has no cookie banners.': 'Daydream toont geen advertenties, gebruikt geen trackers en heeft geen cookiebanners.',
      'YOUR SPACE, YOUR RULES. THE PHYSICS ARE NOT NEGOTIABLE.': 'JOUW RUIMTE, JOUW REGELS. DE NATUURKUNDE ONDERHANDELT NIET.',
      'a universe of': 'een universum van', 'your own making.': 'je eigen makelij.', 'no refunds.': 'geen restitutie.', '01 / YOUR SPACE': '01 / JOUW RUIMTE',
      'THE MAGIC STARTS HERE. SORT OF.': 'HIER BEGINT DE MAGIE. ZO ONGEVEER.', 'What are we making today?': 'Wat gaan we vandaag maken?',
      'Try a built-in command, or connect an AI for ideas. It has plenty. Quality varies.': 'Probeer een ingebouwde opdracht, of koppel een AI voor ideeën. Die heeft er genoeg. Kwaliteit wisselt.',
      'Describe what you want to create': 'Beschrijf wat je wilt maken', 'Describe something. Be brave. Or at least specific.': 'Beschrijf iets. Wees dapper. Of in elk geval specifiek.',
      'JUST ASK': 'VRAAG HET GEWOON', 'IMAGE AI': 'AFBEELDING-AI', 'Describe the image you want': 'Beschrijf de afbeelding die je wilt', 'Describe a widget, or an image like a lighthouse at sunset…': 'Beschrijf een widget, of een afbeelding zoals een vuurtoren bij zonsondergang…', 'Or only an image: a lighthouse at sunset…': 'Of alleen een afbeelding: een vuurtoren bij zonsondergang…', 'Generate image': 'Afbeelding genereren', 'a lighthouse at sunset': 'een vuurtoren bij zonsondergang', 'Create': 'Maak', 'Build progress': 'Voortgang van de bouw', 'Cancel': 'Annuleren',
      'TRY ASKING': 'PROBEER TE VRAGEN', "Today's news": 'Nieuws van vandaag', 'Add a clock': 'Voeg een klok toe', 'Weather in Rotterdam': 'Weer in Rotterdam',
      'Change the vibe': 'Verander de sfeer', 'Generate an image of …': 'Genereer een afbeelding van …', 'Latest news about Ukraine': 'Laatste nieuws over Oekraïne', 'Make a study about birds': 'Maak een studie over vogels', 'Build a functional calculator': 'Bouw een functionele rekenmachine',
      'YOUR LITTLE UNIVERSE (POPULATION: WHATEVER YOU MAKE)': 'JOUW KLEINE UNIVERSUM (BEVOLKING: WAT JE MAAKT)', 'A space to make your own': 'Een ruimte om van jezelf te maken', 'A space to make your own.': 'Een ruimte om van jezelf te maken.',
      'Everything you create, right where you left it. Unlike your keys.': 'Alles wat je maakt, precies waar je het liet. In tegenstelling tot je sleutels.', 'Clear desktop': 'Bureaublad leegmaken',
      'Nothing here yet. Bold minimalism.': 'Nog niets hier. Gedurfd minimalisme.', 'Your creations will live here. Start with an idea above. Any idea. We have low standards.': 'Je creaties wonen hier. Begin met een idee hierboven. Welk idee dan ook. Onze lat ligt laag.',
      'BUILT FOR WHATEVER IS ON YOUR MIND': 'GEBOUWD VOOR WAT JE OOK BEZIGHOUDT', 'STAY CURIOUS. HYDRATE.': 'BLIJF NIEUWSGIERIG. DRINK WATER.',
      'THE LITTLE THINGS': 'DE KLEINE DINGEN', 'A moment for': 'Een moment voor', 'right now.': 'nu.', 'It passed.': 'Het is voorbij.',
      'WEATHER': 'WEER', 'Looking at the sky…': 'Naar de lucht aan het kijken…', 'Enter a city. Any city.': 'Voer een stad in. Elke stad.', 'City': 'Stad', 'Go': 'Ga',
      'YOUR LOCAL TIME': 'JOUW LOKALE TIJD', 'Analog clock': 'Analoge klok', 'Local time': 'Lokale tijd', 'Show more ↗': 'Toon meer ↗', 'Fetching reality…': 'Werkelijkheid ophalen…',
      'No news right now. Enjoy the silence.': 'Geen nieuws op dit moment. Geniet van de stilte.',
      'A LITTLE REMINDER': 'EEN KLEINE HERINNERING', 'There are several wrong ways to make this space': 'Er zijn meerdere verkeerde manieren om deze ruimte', 'yours.': 'van jou te maken.', 'Try anyway.': 'Probeer het toch.',
      'MAKE SOMETHING. ANYTHING.': 'MAAK IETS. WAT DAN OOK.', 'YOUR SPACE IS': 'JOUW RUIMTE IS', 'FULL OF POSSIBILITY.': 'VOL MOGELIJKHEDEN.', 'AND SOME EMPTY SPACE.': 'EN WAT LEGE RUIMTE.',
      'Desktop taskbar': 'Taakbalk', 'Minimize': 'Minimaliseren', 'Maximize or restore': 'Maximaliseren of herstellen', 'Close': 'Sluiten', 'Download ↓': 'Downloaden ↓',
      'Weather by Open-Meteo ↗': 'Weer van Open-Meteo ↗', 'Not working? Rebuild and re-test this app': 'Werkt niet? Bouw en test deze app opnieuw', 'Not what you wanted? Rebuild this window': 'Niet wat je wilde? Bouw dit venster opnieuw', 'Trying again. Optimism restored...': 'Opnieuw proberen. Optimisme hersteld...', 'Could not rebuild the window.': 'Kon het venster niet opnieuw bouwen.', 'Apply change': 'Wijziging toepassen', 'Another city…': 'Een andere stad…', 'Another topic…': 'Een ander onderwerp…', 'Change or improve this clock…': 'Wijzig of verbeter deze klok…', 'Change this image…': 'Wijzig deze afbeelding…', 'Change or improve this…': 'Wijzig of verbeter dit…', 'Improving this window...': 'Dit venster verbeteren...', 'The headlines are fresh. The world is not.': 'De koppen zijn vers. De wereld niet.', 'Clock refreshed. Time marches on.': 'Klok ververst. De tijd gaat door.', 'This news window is too old to refresh. Ask for the news again.': 'Dit nieuwsvenster is te oud om te verversen. Vraag het nieuws opnieuw op.',
      'Clear skies. Suspicious.': 'Heldere lucht. Verdacht.', 'Partly cloudy. Commit to something.': 'Half bewolkt. Kies eens iets.', 'Foggy. Good luck out there': 'Mistig. Succes daarbuiten', 'Drizzle. Neither rain nor dry': 'Motregen. Niet nat, niet droog',
      'Rainy. Wet, as predicted': 'Regenachtig. Nat, zoals voorspeld', 'Snowy. Pretty, until Monday': 'Sneeuw. Mooi, tot maandag', 'Thunderstorms. Stay in': 'Onweer. Blijf binnen', 'Weather. Of some kind': 'Weer. Van een of andere soort',
      'WELCOME TO DAYDREAM': 'WELKOM BIJ DAYDREAM', 'Choose your AI': 'Kies je AI', 'AI provider': 'AI-aanbieder',
      'Daydream needs an AI to build things. It has the ambition but not the brain. Pick one. You can change your mind later. Most people do.': 'Daydream heeft een AI nodig om dingen te bouwen. Het heeft de ambitie, maar niet het brein. Kies er een. Je kunt later van gedachten veranderen. De meeste mensen doen dat.',
      'Google Gemini': 'Google Gemini', 'Fast · free or paid key': 'Snel · gratis of betaalde sleutel', 'OpenAI': 'OpenAI', 'Fast · paid usage': 'Snel · betaald gebruik', 'Local with Ollama': 'Lokaal met Ollama', 'Slow · private and free': 'Traag · privé en gratis',
      'API key': 'API-sleutel', 'Paste your key': 'Plak je sleutel', 'A key is already saved. Leave this empty to keep using it.': 'Er is al een sleutel opgeslagen. Laat dit leeg om die te blijven gebruiken.',
      "· The key stays in this browser's local storage.": '· De sleutel blijft in de lokale opslag van deze browser.',
      'Forget my keys and AI settings': 'Vergeet mijn sleutels en AI-instellingen',
      'Done. Your keys and AI settings are gone from this browser.': 'Klaar. Je sleutels en AI-instellingen zijn uit deze browser gewist.',
      'Model': 'Model', 'Pick a suggestion or type any model name your account can use.': 'Kies een suggestie of typ een modelnaam die je account kan gebruiken.',
      'Google Search (real-time information)': 'Google Zoeken (actuele informatie)', 'Lets Gemini look up current facts, like news, prices or scores, before it builds an app. Makes generating a bit slower.': 'Laat Gemini actuele feiten opzoeken, zoals nieuws, prijzen of scores, voordat het een app bouwt. Maakt genereren iets trager.',
      'Connect': 'Verbinden', 'Save and connect': 'Opslaan en verbinden', 'Use this model': 'Gebruik dit model', 'Skip for now': 'Nu overslaan', 'Testing your key…': 'Je sleutel testen…', 'Checking Ollama…': 'Ollama controleren…',
      'Get a free Gemini key': 'Haal een gratis Gemini-sleutel op', 'Get an OpenAI key (needs billing credit)': 'Haal een OpenAI-sleutel op (vereist tegoed)', 'Gemini API key': 'Gemini API-sleutel', 'OpenAI API key': 'OpenAI API-sleutel', 'OpenRouter API key': 'OpenRouter API-sleutel', 'Get an OpenRouter key': 'Haal een OpenRouter-sleutel op', 'Many models · one key': 'Veel modellen · één sleutel', 'Use a free model': 'Gebruik een gratis model', 'Web search (real-time information)': 'Zoeken op internet (actuele informatie)', 'Lets the AI look up current facts, like news, prices or scores, on the internet. Slower, and may cost a little extra credit.': 'Laat de AI actuele feiten, zoals nieuws, prijzen of uitslagen, opzoeken op internet. Trager en kan wat extra tegoed kosten.', 'Picks a free model automatically. Needs no credit, but can be slower, busier and less capable.': 'Kiest automatisch een gratis model. Geen tegoed nodig, maar kan trager, drukker en minder slim zijn.',
      'Image generation': 'Afbeeldingen genereren', 'Optional. Lets you ask for pictures, like “draw a lighthouse at sunset”. Artistic talent not included, but the AI has some.': 'Optioneel. Laat je om afbeeldingen vragen, zoals “teken een vuurtoren bij zonsondergang”. Artistiek talent niet inbegrepen, maar de AI heeft wat.',
      'Image provider': 'Afbeeldingsaanbieder', 'Off': 'Uit', 'No images': 'Geen afbeeldingen', 'Pollinations.ai': 'Pollinations.ai', 'Free · no key': 'Gratis · geen sleutel', 'Cloudflare Workers AI': 'Cloudflare Workers AI', 'Free tier · token': 'Gratis laag · token',
      'Cloudflare account ID': 'Cloudflare-account-ID', 'API token': 'API-token', 'Paste your token': 'Plak je token', 'A token is already saved. Leave this empty to keep using it.': 'Er is al een token opgeslagen. Laat dit leeg om die te blijven gebruiken.',
      'Create a token': 'Maak een token', 'with the “Workers AI” permission. The token stays in this browser\'s local storage.': 'met de machtiging “Workers AI”. Het token blijft in de lokale opslag van deze browser.',
      'Your image descriptions are sent to Pollinations.ai. Nothing else is.': 'Je afbeeldingsbeschrijvingen worden naar Pollinations.ai gestuurd. Niets anders.',
      'Save image settings': 'Afbeeldingsinstellingen opslaan', 'Saving…': 'Opslaan…', 'Making a test image…': 'Testafbeelding maken…', 'Image generation is off.': 'Afbeeldingen genereren staat uit.', 'Image generation is ready. Try “draw a lighthouse at sunset”.': 'Afbeeldingen genereren is klaar. Probeer “teken een vuurtoren bij zonsondergang”.',
      'News alerts': 'Nieuwsmeldingen', 'Optional. Get a notification when your country\'s news source publishes something new, while Daydream is open. Reality, delivered in small doses.': 'Optioneel. Krijg een melding wanneer de nieuwsbron van je land iets nieuws publiceert, terwijl Daydream openstaat. De werkelijkheid, in kleine doses.',
      'Your country': 'Jouw land', 'Notify me about new headlines': 'Meld me nieuwe koppen', 'Save news settings': 'Nieuwsinstellingen opslaan', 'News alerts are off. Ignorance is bliss.': 'Nieuwsmeldingen staan uit. Onwetendheid is een zegen.',
      'Language': 'Taal', 'General': 'Algemeen', 'Images': 'Afbeeldingen', 'News': 'Nieuws', 'Dismiss': 'Sluiten', 'Your language': 'Jouw taal', 'Used for the whole website. The AI also writes its answers and apps in this language.': 'Wordt voor de hele website gebruikt. De AI schrijft zijn antwoorden en apps ook in deze taal.',
      'Close ': 'Sluiten ', 'Install and start Ollama': 'Installeer en start Ollama', ', then reopen this screen.': ', open dit scherm daarna opnieuw.',
      'Local with Strata': 'Lokaal met Strata', 'Fast local · OpenAI-compatible': 'Sneller lokaal · OpenAI-compatibel', 'Strata server URL': 'Strata-server-URL', 'Default port is 1234.': 'De standaardpoort is 1234.', 'Get Strata': 'Haal Strata', 'Loaded model': 'Geladen model', 'Strata key (optional)': 'Strata-sleutel (optioneel)', 'Checking Strata…': 'Strata controleren…', 'Strata is running at ': 'Strata draait op ', 'Strata was not found at ': 'Strata is niet gevonden op ', ', start it, then reopen this screen.': ', start het, en open dit scherm daarna opnieuw.', 'Paste the key Strata shows in its server settings.': 'Plak de sleutel die Strata in zijn serverinstellingen toont.', 'Strata is running but has no models loaded. Load a model in Strata, then reopen this screen.': 'Strata draait, maar heeft geen model geladen. Laad een model in Strata en open dit scherm opnieuw.',
      'Your browser could not save this desktop. Changes may not persist. Browsers have moods.': 'Je browser kon dit bureaublad niet opslaan. Wijzigingen blijven mogelijk niet behouden. Browsers hebben nukken.',
      'Another build is still running. Patience is a virtue. Or cancel it.': 'Er loopt nog een bouwproces. Geduld is een schone zaak. Of annuleer het.',
      'Making a little magic. Mostly arithmetic...': 'Een beetje magie maken. Vooral rekenwerk...', 'Cancelled. We never speak of it.': 'Geannuleerd. We spreken er nooit over.',
      'Something went wrong. Please try again. Or don\'t. Your call.': 'Er ging iets mis. Probeer het opnieuw. Of niet. Jouw keuze.',
      'Your desktop is clear. Very zen. Very empty.': 'Je bureaublad is leeg. Heel zen. Heel leeg.', 'Your image is ready. Frame it or don\'t.': 'Je afbeelding is klaar. Lijst hem in, of niet.',
      'Painting your image… art takes time. This is mostly waiting.': 'Je afbeelding schilderen… kunst kost tijd. Het is vooral wachten.', 'Here are the latest headlines from NOS. Brace yourself.': 'Hier zijn de laatste koppen van NOS. Zet je schrap.',
      'A clock for your desktop. Time will now be visible. Sorry.': 'Een klok voor je bureaublad. De tijd is nu zichtbaar. Sorry.', 'Your new window is ready. It has opinions.': 'Je nieuwe venster is klaar. Het heeft meningen.',
      'Designing your theme. Taste is subjective…': 'Je thema ontwerpen. Smaak is subjectief…', 'Opening. Almost there. Probably.': 'Openen. Bijna klaar. Waarschijnlijk.',
      'Designing and writing the app. Typing very fast...': 'De app ontwerpen en schrijven. Heel snel typen...', 'Applying your change. Politely...': 'Je wijziging doorvoeren. Beleefd...', 'Pressing every button, like a toddler in an elevator...': 'Op elke knop drukken, als een peuter in een lift...',
      'Twelve workspaces is the limit. Even desks have boundaries.': 'Twaalf werkruimtes is de limiet. Zelfs bureaus hebben grenzen.', 'News from the Netherlands': 'Nieuws uit Nederland',
      'Tell me a city, for example: “show the weather in Rotterdam”. I can\'t guess. I tried.': 'Noem een stad, bijvoorbeeld: “toon het weer in Rotterdam”. Ik kan niet raden. Ik heb het geprobeerd.',
      'Could not reach the server. Is it running? It does enjoy a nap.': 'Kon de server niet bereiken. Draait die wel? Hij houdt van een dutje.',
      'Choose an AI provider first: open "AI settings" in the left sidebar. The AI cannot read minds. Yet.': 'Kies eerst een AI-aanbieder: open “AI-instellingen” in de linkerzijbalk. De AI kan nog geen gedachten lezen. Nog niet.',
      'The request failed.': 'Het verzoek is mislukt.', 'Could not load the news.': 'Kon het nieuws niet laden.', 'Could not read the news feed.': 'Kon de nieuwsfeed niet lezen.', 'No headlines are available right now.': 'Er zijn nu geen koppen beschikbaar.', 'Could not load the weather.': 'Kon het weer niet laden.'
    },
    patterns: [
      [/^(Delete|Rename) (.+)$/, (m, t) => `${m[1] === 'Delete' ? 'Verwijder' : 'Hernoem'} ${t(m[2])}`],
      [/^Weather in (.+)$/, m => `Weer in ${m[1]}`], [/^News from (.+)$/, (m, t) => `Nieuws uit ${t(m[1])}`],
      [/^Latest news: (.+)$/, m => `Laatste nieuws: ${m[1]}`], [/^Top 10: (.+)$/, m => `Top 10: ${m[1]}`],
      [/^Study: (.+)$/, m => `Studie: ${m[1]}`], [/^STUDY: (.+)$/, m => `STUDIE: ${m[1]}`], [/^Workspace (\d+)$/, m => `Werkruimte ${m[1]}`],
      [/^NEWS · (.+)$/, m => `NIEUWS · ${m[1]}`], [/^WORKSPACE (\d+)$/, m => `WERKRUIMTE ${m[1]}`], [/^Wind (\d+) km\/h$/, m => `Wind ${m[1]} km/u`],
      [/^Latest headlines from (.+)$/, m => `Laatste koppen van ${m[1]}`], [/^opens original articles$/, () => 'opent de originele artikelen'], [/^the world continues$/, () => 'de wereld draait door'],
      [/^Change or improve (.+)$/, m => `Wijzig of verbeter ${m[1]}`], [/^Improving (.+)\.\.\.$/, m => `${m[1]} verbeteren...`], [/^Rebuilding (.+)\.\.\.$/, m => `${m[1]} opnieuw bouwen...`],
      [/^Testing fix (\d+) of (\d+)\. Optimism remains\.\.\.(.*)$/, m => `Reparatie ${m[1]} van ${m[2]} testen. Het optimisme blijft...${m[3]}`],
      [/^Studying (.+)… reading things so you don't have to\.$/, m => `${m[1]} bestuderen… dingen lezen zodat jij dat niet hoeft.`],
      [/^Study on (.+) is open\. Painting an illustration…$/, m => `Studie over ${m[1]} is open. Een illustratie schilderen…`],
      [/^Your study on (.+) is ready in its own workspace\.(.*)$/, m => `Je studie over ${m[1]} staat klaar in een eigen werkruimte.${m[2]}`],
      [/^The illustration failed: (.+)$/, (m, t) => ` De illustratie is mislukt: ${t(m[1])}`],
      [/^Here's the latest on (.+)\. Opinions not included\.$/, m => `Hier is het laatste over ${m[1]}. Meningen niet inbegrepen.`],
      [/^Weather for (.+) is in your taskbar\. Glance at it nervously\.$/, m => `Het weer voor ${m[1]} staat in je taakbalk. Kijk er nerveus naar.`],
      [/^Here's the weather in (.+)\. We didn't make it\. We just report it\.$/, m => `Hier is het weer in ${m[1]}. Wij hebben het niet gemaakt. Wij melden het alleen.`],
      [/^Your (.+) theme is ready\. Everything looks different\. You're welcome\.$/, m => `Je ${m[1]}-thema is klaar. Alles ziet er anders uit. Graag gedaan.`],
      [/^Your “(.+)” theme is ready\. Bold choice\.$/, m => `Je thema “${m[1]}” is klaar. Gedurfde keuze.`],
      [/^(.+) is connected\. Ask for anything\. Within reason\.$/, m => `${m[1]} is verbonden. Vraag om alles. Binnen redelijke grenzen.`],
      [/^Detected from your browser: (.+)\. Change it if we guessed wrong\.$/, m => `Herkend uit je browser: ${m[1]}. Pas het aan als we het fout hadden.`],
      [/^Saved\. You'll hear about new headlines while Daydream is open\.(.*)$/, m => `Opgeslagen. Je hoort van nieuwe koppen zolang Daydream openstaat.${m[1]}`],
      [/^Couldn't refresh taskbar weather: (.+)$/, (m, t) => `Kon het taakbalkweer niet verversen: ${t(m[1])}`],
      [/^AI: (.+)$/, m => `AI: ${m[1]}`]
    ]
  };

  const packs = { nl };
  let lang = 'en';
  try { const saved = localStorage.getItem(storeKey); lang = saved && LANGUAGES[saved] ? saved : (LANGUAGES[(navigator.language || '').slice(0, 2).toLowerCase()] ? (navigator.language || '').slice(0, 2).toLowerCase() : 'en'); } catch { /* storage blocked */ }

  function translate(text) {
    const pack = packs[lang];
    if (!pack || !text) return text;
    const key = text.replace(/\s+/g, ' ').trim();
    if (!key) return text;
    if (pack.exact[key]) return text.replace(/\S[\s\S]*\S|\S/, () => pack.exact[key]);
    for (const [pattern, build] of pack.patterns) {
      const match = key.match(pattern);
      if (match) return text.replace(/\S[\s\S]*\S|\S/, build(match, translate));
    }
    if (key.includes(' · ')) {
      const parts = key.split(' · ');
      const out = parts.map(translate);
      if (out.some((part, index) => part !== parts[index])) return text.replace(/\S[\s\S]*\S|\S/, out.join(' · '));
    }
    return text;
  }

  const shownText = new WeakMap();
  const originalText = new WeakMap();
  const originalAttr = new WeakMap();
  const attributes = ['placeholder', 'aria-label', 'title'];

  function applyText(node) {
    if (node.parentElement?.closest('script,style,svg,[data-no-i18n]')) return;
    if (shownText.has(node) && shownText.get(node) === node.data) {
      if (lang === 'en') { node.data = originalText.get(node); shownText.delete(node); }
      else if (translate(originalText.get(node)) !== node.data) node.data = translate(originalText.get(node)), shownText.set(node, node.data);
      return;
    }
    originalText.set(node, node.data);
    const next = translate(node.data);
    if (next !== node.data) { node.data = next; shownText.set(node, next); } else shownText.delete(node);
  }

  function applyAttributes(el) {
    let record = originalAttr.get(el);
    attributes.forEach(name => {
      if (!el.hasAttribute(name)) return;
      const current = el.getAttribute(name);
      const known = record?.[name];
      const source = known && known.shown === current ? known.original : current;
      const next = translate(source);
      (record = record || {})[name] = { original: source, shown: next };
      originalAttr.set(el, record);
      if (next !== current) el.setAttribute(name, next);
    });
  }

  function walk(root) {
    if (root.nodeType === 3) return applyText(root);
    if (root.nodeType !== 1) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    list.forEach(applyText);
    [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')].forEach(applyAttributes);
  }

  let busy = false;
  const observer = new MutationObserver(records => {
    if (busy) return;
    busy = true;
    records.forEach(record => {
      if (record.type === 'characterData') applyText(record.target);
      else if (record.type === 'attributes') applyAttributes(record.target);
      else record.addedNodes.forEach(walk);
    });
    busy = false;
  });

  const sourceTitle = document.title;
  function applyAll() {
    document.documentElement.lang = lang;
    document.title = lang === 'nl' ? 'Daydream — jouw ruimte, jouw manier' : sourceTitle;
    busy = true;
    walk(document.body);
    busy = false;
  }

  window.i18n = {
    languages: LANGUAGES,
    get lang() { return lang; },
    get aiLanguage() { return LANGUAGES[lang].ai; },
    get locale() { return lang === 'en' ? undefined : lang; },
    t: translate,
    set(next) {
      if (!LANGUAGES[next] || next === lang) return;
      lang = next;
      try { localStorage.setItem(storeKey, lang); } catch { /* storage blocked */ }
      applyAll();
      document.dispatchEvent(new CustomEvent('languagechange'));
    }
  };

  const start = () => {
    applyAll();
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
