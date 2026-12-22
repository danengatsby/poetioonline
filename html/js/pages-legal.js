/* POETIO pages: privacy policy, terms of use, contact form. Long texts are written per language here (not in js/i18n.js). */
(function(){
"use strict";
const {pages, api, t, esc, $} = P;
const UPDATED = "2026-12-22";
const sec = (h, body, id) => `<h2${id ? ` id="${id}"` : ""}>${h}</h2>${body}`;
const ul = items => `<ul>${items.map(i=>`<li>${i}</li>`).join("")}</ul>`;
const page = (title, html, updated=UPDATED) => `<div class="narrow-wide legal"><h1>${title}</h1><p class="muted small">${t("Last updated")}: ${P.fmtDate(updated)}</p>${html}</div>`;
const contactLink = () => `<a href="#/contact">${t("contact form")}</a>`;

/* ---------- privacy ---------- */
const PRIVACY = {
en: () => `
<p>POETIO (poetio.online) is a poetry community. This page explains what personal data we keep, why, for how long, and what you can do about it. We never sell your data. We show labelled sponsored messages without tracking. A submitted campaign stores its author, dates, link and text for editorial review. YouTube is contacted only when you load a video. Profile covers and poem images are public. Subscriptions use Gmail after address verification. Unsubscribe on the subscriptions page. Game scores and badges are stored with your account. Public rankings exclude hidden profiles.</p>
${sec("Who is responsible", `<p>The site is run by the POETIO team, which is the data controller. You can reach us at any time through the ${contactLink()}.</p>`)}
${sec("What we keep", ul([
 "<b>Account:</b> username, pen name, password (stored only as a salted scrypt hash, never in clear), your security question and its answer (the answer stored only as a scrypt hash), and the e-mail address, country, short bio and profile photo if you choose to give them.",
 "<b>What you publish:</b> poems, comments, forum topics and replies, books, likes, follows, contest and challenge entries, reports you file and Premium requests.",
 "<b>Notifications</b> about activity on your content (who commented, liked, followed you or replied to you), kept for at most 180 days.",
 "<b>Messages</b> you send through the contact form (name, the e-mail address if you give one, the message).",
 "<b>Technical data:</b> the web server writes an access log (IP address, date, requested page, browser) that is deleted automatically after 14 days. For traffic monitoring and abuse prevention, a separate administrator-only log keeps your IP address, visit time, page path, poet and poem title where applicable and signed-in member identity for 14 days. The application estimates the location locally from the IP address and excludes URL parameters and form contents from this log. Temporary IP counters also help prevent abuse and duplicate views."
]))}
${sec("Private conversations and reading", `<p>Audio readings attached to poems are public and can be removed by the author. Votes for future features are stored with your account. Optional reading subscriptions use a separately confirmed email address. Unsubscribing removes it. Wall posts, quotes, stories, articles and replies are public. Private messages are stored on our server and visible in the application only to the two participants. They are deleted when either account is deleted. You can block a sender or turn off messaging in settings.</p><p>We save the identifiers of poems you open while signed in to build your unread list. You can clear this history. Saved local duels are private to your account and can be deleted individually. These records and your list of blocked senders are removed with your account. Online visibility is optional. Members see your presence only while you are listed and have been active within the last minute. Guests can see it only if you separately opt in on the <a href='/poetry/online'>public list</a>. You can turn this off there at any time.</p><p>Personal blogs are public. Online duel invitations are private. Both texts appear together for voting, with names revealed after voting. The server records each ballot to prevent repeat votes. Readers see totals. Editors can review anthology submissions and private sources supplied with tributes. Only approved tributes appear publicly. Premium gift invitations and responses are kept in the participants’ accounts.</p>`)}
${sec("Cookies and local storage", `<p>We use a single cookie, <code>pn_sid</code>, which keeps you signed in (strictly necessary, valid for 30 days or until you sign out; if you untick “Remember me”, only until you close the browser). Your browser also remembers your language and saves unpublished drafts locally for your account. The editor clears each draft on publication or discard and removes your drafts when you sign out. Clearing browser data also removes drafts. Embedded video is optional and subject to YouTube’s own data practices.</p>`, "cookies")}
${sec("Why (legal basis)", ul([
 "to run your account and publish what you post — the contract between you and POETIO (GDPR art. 6(1)(b));",
 "to keep the site secure, prevent spam and moderate content — our legitimate interest (art. 6(1)(f));",
 "to answer your messages — your request / our legitimate interest."
]))}
${sec("What is public", `<p>Your pen name, country, bio, the date you joined and everything you publish (poems, comments, forum posts, books) are visible to everyone. Your username is visible in your profile address. Your password, e-mail address, security question and the messages you send us are never public. We use the e-mail address only to help you recover your account.</p>`)}
${sec("Who else processes the data", `<p>The site is hosted on a server rented from Amazon Web Services in the European Union (Stockholm, Sweden), which only stores it on our behalf. Fonts are served locally. Gmail processes subscription messages and the recipient address. Loading a video connects your browser to YouTube.</p>`)}
${sec("How long", ul([
 "your account and what you posted: until you delete them;",
 "when you delete your account, everything you posted is deleted at once; copies may remain in our backups for up to 14 days;",
 "server logs: 14 days; contact messages: as long as needed to answer them, at most 2 years."
]))}
${sec("Your rights", `<p>You can at any time: see and download all your data (<a href="#/account">Account → Download my data</a>), correct it (edit your profile), delete your account and everything in it (<a href="#/account">Account → Delete my account</a>), object to or ask us to restrict processing, or ask a question — through the ${contactLink()}. You can also complain to the data protection authority; in Romania that is ANSPDCP (<a href="https://www.dataprotection.ro" rel="noopener">dataprotection.ro</a>).</p>`)}
${sec("Age", `<p>You must be at least 16 to create an account.</p>`)}
${sec("Changes", `<p>If this policy changes in a way that matters, we will say so on the blog and update the date above.</p>`)}`,
ro: () => `
<p>POETIO (poetio.online) este o comunitate de poezie. Pagina aceasta explică ce date personale păstrăm, de ce, cât timp și ce poți face în legătură cu ele. Nu vindem date. Mesajele sponsorizate sunt marcate și afișate fără urmărire. Pentru evaluarea propunerilor păstrăm autorul, perioada, linkul și textul. YouTube este contactat numai când alegi să încarci un videoclip. Imaginile atașate poeziilor și copertele de profil sunt publice. Abonările la lectură folosesc Gmail pentru expediere după verificarea adresei. Te poți dezabona din pagina de abonări. Punctajele și insignele se păstrează în cont. Clasamentele publice exclud profilurile ascunse.</p>
${sec("Cine răspunde", `<p>Site-ul este administrat de echipa POETIO, care este operatorul datelor. Ne poți scrie oricând prin ${contactLink()}.</p>`)}
${sec("Ce păstrăm", ul([
 "<b>Contul:</b> numele de utilizator, pseudonimul, parola (păstrată doar ca hash scrypt cu sare, niciodată în clar), întrebarea de securitate și răspunsul ei (răspunsul păstrat doar ca hash scrypt) și, dacă alegi să le completezi, adresa de e-mail, țara, scurta biografie și fotografia de profil.",
 "<b>Ce publici:</b> poezii, comentarii, subiecte și răspunsuri pe forum, cărți, aprecieri, urmăriri, înscrieri la concursuri și provocări, raportările pe care le faci și cererile de Premium.",
 "<b>Notificări</b> despre activitatea legată de conținutul tău (cine a comentat, a apreciat, te-a urmărit sau ți-a răspuns), păstrate cel mult 180 de zile.",
 "<b>Mesajele</b> trimise prin formularul de contact (nume, adresa de e-mail dacă o dai, mesajul).",
 "<b>Date tehnice:</b> serverul web scrie un jurnal de acces (adresa IP, data, pagina cerută, browserul), șters automat după 14 zile. Pentru monitorizarea traficului și prevenirea abuzurilor, un jurnal separat, vizibil doar administratorilor, păstrează timp de 14 zile adresa IP, data și ora vizitei, calea paginii, numele poetului și titlul poeziei unde este cazul și identitatea membrului autentificat. Aplicația estimează locația pe server, fără a transmite IP-ul unui serviciu extern. Jurnalul aplicației exclude parametrii URL și conținutul formularelor. Contoarele temporare bazate pe IP ajută și la prevenirea abuzurilor și a vizualizărilor duplicate."
]))}
${sec("Conversații private și lecturi", `<p>Recitările publicate lângă poezii sunt publice și pot fi șterse de autor. Voturile pentru idei se păstrează în cont. Pentru abonările opționale se folosește o adresă de e-mail confirmată separat. Adresa se șterge la dezabonare. Postările de pe perete, citatele, povestirile, articolele și răspunsurile sunt publice. Serverul păstrează mesajele private. În aplicație, doar cei doi participanți pot vedea conversația. Mesajele se șterg când oricare dintre ei își șterge contul. Poți bloca un expeditor sau dezactiva mesageria din setări.</p><p>Păstrăm identificatorii poeziilor deschise după autentificare pentru lista de poezii necitite. Poți șterge istoricul. Duelurile locale pe care alegi să le salvezi sunt vizibile doar în contul tău și pot fi șterse individual. Aceste înregistrări și lista expeditorilor blocați dispar la ștergerea contului. Dacă alegi să apari online, membrii te văd cât timp profilul tău este în director și ai fost activ în ultimul minut. Vizitatorii îți văd prezența numai dacă accepți separat afișarea în <a href='/poetry/online'>lista publică</a>. Poți dezactiva opțiunea oricând din aceeași pagină.</p><p>Blogurile personale sunt publice. Invitațiile la duel online sunt private. Cele două texte apar împreună la vot, iar numele autorilor apar după vot. Serverul înregistrează voturile individuale pentru a evita voturile multiple. Cititorii văd totalurile. Redacția poate verifica propunerile pentru antologii și sursele private ale omagiilor. Se publică numai omagiile aprobate. Invitațiile și răspunsurile pentru cadouri Premium se păstrează în conturile participanților.</p>`)}
${sec("Cookie-uri și stocare locală", `<p>Folosim un singur cookie, <code>pn_sid</code>, care te ține autentificat (strict necesar, valabil 30 de zile sau până te deconectezi; dacă debifezi „Ține-mă minte”, doar până închizi browserul). Browserul reține limba interfeței și salvează local ciornele contului tău. Ciorna se șterge când publici sau renunți la ea. La deconectare sau la ștergerea datelor din browser, ciornele se șterg. Redarea video este opțională și folosește politica de date YouTube.</p>`, "cookies")}
${sec("De ce (temeiul legal)", ul([
 "pentru a-ți administra contul și a publica ce postezi — contractul dintre tine și POETIO (art. 6 alin. (1) lit. b) GDPR);",
 "pentru securitatea site-ului, oprirea spamului și moderare — interesul nostru legitim (art. 6 alin. (1) lit. f));",
 "pentru a răspunde mesajelor tale — cererea ta / interesul nostru legitim."
]))}
${sec("Ce este public", `<p>Pseudonimul, țara, biografia, data înscrierii și tot ce publici (poezii, comentarii, mesaje pe forum, cărți) sunt vizibile pentru toți. Numele de utilizator apare în adresa profilului. Parola, adresa de e-mail, întrebarea de securitate și mesajele pe care ni le trimiți nu sunt niciodată publice. Adresa de e-mail o folosim doar ca să te ajutăm să-ți recuperezi contul.</p>`)}
${sec("Cine mai prelucrează datele", `<p>Site-ul rulează pe un server închiriat de la Amazon Web Services în Uniunea Europeană (Stockholm, Suedia), care doar le stochează în numele nostru. Fonturile vin de pe serverul nostru. Gmail procesează mesajele de abonare și adresa destinatarului. Încărcarea unui videoclip conectează browserul la YouTube.</p>`)}
${sec("Cât timp", ul([
 "contul și ce ai publicat: până le ștergi;",
 "când îți ștergi contul, tot ce ai publicat este șters imediat; copii pot rămâne în backup-uri cel mult 14 zile;",
 "jurnalele serverului: 14 zile; mesajele de contact: cât e nevoie ca să răspundem, cel mult 2 ani."
]))}
${sec("Drepturile tale", `<p>Poți oricând: să vezi și să descarci toate datele tale (<a href="#/account">Cont → Descarcă datele mele</a>), să le corectezi (editând profilul), să îți ștergi contul cu tot conținutul (<a href="#/account">Cont → Șterge contul</a>), să te opui prelucrării sau să ceri restricționarea ei ori să pui o întrebare — prin ${contactLink()}. Poți depune și o plângere la ANSPDCP (<a href="https://www.dataprotection.ro" rel="noopener">dataprotection.ro</a>).</p>`)}
${sec("Vârsta", `<p>Trebuie să ai cel puțin 16 ani ca să îți faci cont.</p>`)}
${sec("Modificări", `<p>Dacă politica se schimbă într-un mod important, anunțăm pe blog și actualizăm data de mai sus.</p>`)}`
};

/* ---------- terms ---------- */
const TERMS = {
en: () => `
${sec("1. The service", `<p>POETIO is a free community where members publish poems, comment, take part in contests and challenges and talk on the forum. By creating an account you accept these terms and the <a href="#/privacy">Privacy Policy</a>.</p>`)}
${sec("2. Your account", ul(["You must be at least 16.","Keep your password to yourself; you are responsible for what is posted from your account.","One person, one account. Pen names must not impersonate someone else."]))}
${sec("3. Your poems stay yours", `<p>You keep the copyright of everything you publish. You give POETIO a free, non-exclusive permission to show it on the site — including in editors' anthologies and in contest results inside the site — for as long as it stays published. Delete a poem or your account and the permission ends. Classic poems on POETIO are in the public domain.</p>`, "copyright")}
${sec("4. Community rules", ul(["Publish only your own work, or work you have the right to publish. No plagiarism and no poems generated by AI.","Be respectful: no harassment, hate or threats; no sexually explicit content or nudity; nothing illegal.","No spam. Commercial messages require approval through the sponsored messages page.","Moderators may remove content that breaks these rules and suspend accounts. Use “Report” to point something out to them."]))}
${sec("5. Contests and weekly challenges", ul(["Entry is free and limited to one poem per member per contest.","The prize and the judge are shown on each contest page. POETIO offers no cash prizes unless a contest page clearly says so.","Entries must respect the contest's form and line limit; an entered poem cannot be changed while it is being judged.","The judges' decision is final. Results are published on the contest page."]))}
${sec("6. Premium", `<p>Premium is free and is granted by the POETIO team on request. It can be withdrawn if the rules are broken.</p>`)}
${sec("7. Copyright complaints", `<p>If you think something on POETIO infringes your rights, tell us through the ${contactLink()} with a link to the page; we will look at it quickly and remove it if the complaint is justified.</p>`)}
${sec("8. Liability and changes", `<p>POETIO is offered as it is, without guarantees of availability. We may change these terms; important changes are announced on the blog. Romanian law applies.</p>`)}`,
ro: () => `
${sec("1. Serviciul", `<p>POETIO este o comunitate gratuită în care membrii publică poezii, comentează, participă la concursuri și provocări și discută pe forum. Creându-ți un cont accepți acești termeni și <a href="#/privacy">Politica de confidențialitate</a>.</p>`)}
${sec("2. Contul tău", ul(["Trebuie să ai cel puțin 16 ani.","Păstrează parola doar pentru tine; răspunzi de ce se publică din contul tău.","O persoană, un cont. Pseudonimul nu are voie să se dea drept altcineva."]))}
${sec("3. Poeziile rămân ale tale", `<p>Păstrezi drepturile de autor pentru tot ce publici. Îi dai POETIO o permisiune gratuită, neexclusivă, de a afișa textele pe site — inclusiv în antologiile editorilor și în rezultatele concursurilor de pe site — cât timp rămân publicate. Dacă ștergi poezia sau contul, permisiunea încetează. Poeziile clasice de pe POETIO sunt în domeniul public.</p>`, "copyright")}
${sec("4. Regulile comunității", ul(["Publică doar texte proprii sau pe care ai dreptul să le publici. Fără plagiat și fără poezii generate de AI.","Fii respectuos: fără hărțuire, ură sau amenințări; fără conținut sexual explicit sau nuditate; nimic ilegal.","Fără spam. Publicitatea comercială necesită aprobarea redacției prin pagina de mesaje sponsorizate.","Moderatorii pot șterge conținutul care încalcă regulile și pot suspenda conturi. Folosește „Raportează” ca să le semnalezi ceva."]))}
${sec("5. Concursuri și provocări săptămânale", ul(["Înscrierea este gratuită, o singură poezie de membru la fiecare concurs.","Premiul și juriul sunt afișate pe pagina fiecărui concurs. POETIO nu oferă premii în bani decât dacă pagina concursului o spune explicit.","Poeziile trebuie să respecte forma și numărul de versuri; o poezie înscrisă nu poate fi modificată cât timp e în jurizare.","Decizia juriului este definitivă. Rezultatele se publică pe pagina concursului."]))}
${sec("6. Premium", `<p>Premium este gratuit și se acordă de echipa POETIO la cerere. Poate fi retras dacă regulile sunt încălcate.</p>`)}
${sec("7. Reclamații privind drepturile de autor", `<p>Dacă un text de pe POETIO îți încalcă drepturile, scrie-ne prin ${contactLink()} cu linkul paginii; verificăm repede și îl ștergem dacă reclamația e întemeiată.</p>`)}
${sec("8. Răspundere și modificări", `<p>POETIO este oferit ca atare, fără garanții de disponibilitate. Putem modifica acești termeni; schimbările importante se anunță pe blog. Se aplică legea română.</p>`)}`
};

pages.privacy = () => page(t("Privacy Policy"), PRIVACY[P.lang==="ro"?"ro":"en"](),"2026-12-21");
pages.terms = () => page(t("Terms of Use"), TERMS[P.lang==="ro"?"ro":"en"]());

/* ---------- contact ---------- */
pages.contact = () => `<div class="narrow"><div class="card"><h1>${t("Contact")}</h1>
  <p class="muted">${t("Questions, suggestions, copyright or privacy requests: write to the POETIO team. Leave an e-mail address if you want an answer.")}</p>
  <form id="ct-form">
    <label for="ct-name">${t("Name")}</label><input id="ct-name" required maxlength="80" value="${esc(P.ME?P.ME.name:"")}">
    <label for="ct-email">${t("E-mail (optional, only for our answer)")}</label><input id="ct-email" type="email" maxlength="120">
    <label for="ct-msg">${t("Message")}</label><textarea id="ct-msg" required minlength="10" maxlength="5000"></textarea>
    <div class="hp" aria-hidden="true"><label for="ct-web">Website</label><input id="ct-web" tabindex="-1" autocomplete="off"></div>
    <p class="small muted">${t("We use your message only to answer you.")} <a href="#/privacy">${t("Privacy Policy")}</a></p>
    <p><button>${t("Send")}</button></p>
  </form></div></div>`;
pages.contact.after = params => {
  if(params.get("topic")==="partnership") $("#ct-msg").value=P.lang==="ro"?"Propunere de parteneriat literar\nOrganizația – \nProiectul – \nPerioada – \n":"Literary partnership proposal\nOrganisation – \nProject – \nDates – \n";
  const f=$("#ct-form"); if(!f) return;
  f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    try{ await api("POST","/contact",{name:$("#ct-name").value,email:$("#ct-email").value.trim(),message:$("#ct-msg").value,website:$("#ct-web").value});
      f.innerHTML=`<p class="ok">✓ ${t("Thank you! Your message has reached the POETIO team.")}</p>`; }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
};
})();
