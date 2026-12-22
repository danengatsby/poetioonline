# Restaurarea POETIO pe poetio.online

Arhivele locale se află în `/var/www/poemnest/backups/daily`. Conțin date private.
Păstrează arhivele și directoarele de restaurare în afara rădăcinii web, cu acces restrâns.

Miniaturile de 96 × 96 px din `data/media/thumbs/` se refac la pornire din fotografiile originale cu `/usr/bin/ffmpeg` și encoderul WebP. Dacă utilitarul lipsește, site-ul folosește fotografiile originale. Păstrează `html/js/data.js` împreună cu serverul, pentru afișarea poeziei zilei și pentru căutare.

1. Dezarhivează copia aleasă într-un director gol și privat. Verifică baza `data/poemnest.db` cu `PRAGMA integrity_check` și `PRAGMA foreign_key_check`. Prima verificare trebuie să returneze `ok`, iar cea de-a doua să nu returneze rânduri.
2. Testează restaurarea pe un port local liber cu Node 22.22.1 sau o versiune compatibilă. Din rădăcina copiei rulează `DATA_DIR="$PWD/data" WEB_ROOT="$PWD/html" SITE_URL=https://poetio.online PORT=39450 /usr/bin/node poemnest/server.js`. Verifică `/api/health`, `/api/home`, `/sitemap.xml` și numărul de poezii. Oprește instanța de probă și folosește o extracție curată pentru instalare.
3. Pentru restaurarea efectivă, salvează întâi versiunea existentă separat și oprește serviciul poemnest. Mută împreună vechea bază, fișierele WAL și SHM, precum și fotografiile într-un director privat de revenire. Instalează conținutul din `data/` în `/var/www/poemnest/data/`, cu acces pentru utilizatorul serviciului. Nu amesteca o bază restaurată cu jurnalele vechi.
4. Instalează codul din `poemnest/` și interfața din `html/` în directoarele omonime din `/var/www`. Păstrează arhivele existente. Serviciul folosește `poemnest/poemnest.service`. Verificarea periodică folosește fișierele `deploy/poemnest-health.service`, `deploy/poemnest-health.timer` și scriptul instalat ca `/usr/local/sbin/poemnest-health`. Verifică drepturile de execuție. Adaugă linia din `deploy/poemnest.cron` o singură dată în crontab-ul utilizatorului ubuntu, păstrând celelalte comenzi.
5. În Nginx, restaurează configurațiile din `poemnest/deploy/` pentru poetio.online și redirecționarea contabo.space. Certificatele TLS și cheile private se gestionează separat prin Certbot. Verifică domeniile, certificatele, reînnoirea și `nginx -t` înainte de reîncărcare.
6. Reîncarcă definițiile systemd, repornește serviciul și temporizatorul. Verifică autentificarea, fotografiile, clasamentele, redirecționările și crearea următoarei copii. Ciornele stocate în browser nu fac parte din arhiva serverului.

## Lectură, recitări și abonări
Recitările sunt fișiere MP3 convertite cu FFmpeg și păstrate în SQLite. Restaurează și locația Nginx pentru încărcări din nginx-poetio-online.conf. Verifică /poetry/map, /poetry/tests și /poetry/weekly în ambele limbi. Harta folosește Natural Earth 1:110m, Admin 0 Countries, date în domeniul public de la https://www.naturalearthdata.com/.

## Ediții prin e-mail

Pe serverul public serviciul primește separat credențialul systemd `edition-smtp` din `/etc/poemnest/edition-smtp`, fișier deținut de root cu modul 0600. Copia de siguranță a aplicației exclude credențialele. Restaurează separat gazda, portul, modul ssl, utilizatorul și parola de aplicație în câte un rând POETIO_SMTP_HOST, POETIO_SMTP_PORT, POETIO_SMTP_TLS, POETIO_SMTP_USER și POETIO_SMTP_PASSWORD, în format cheie=valoare. Expeditorul se vede în mesajele livrate. Pentru schimbarea parolei actualizează și fișierul dedicat de mai sus.

Pe instanța publică verificată, instalează `deploy/edition-smtp.conf` în `/etc/systemd/system/poemnest.service.d/`, apoi execută `systemctl daemon-reload` și repornește serviciul. Verificarea cu `edition-mail.py --check` necesită Python 3 și același credențial systemd. Face autentificare și NOOP, fără expediere. Urmărește erorile de livrare în jurnal. Edițiile sunt verificate la un minut după pornire și apoi din oră în oră.

În medii de test nu instala acest fișier systemd și nu configura POETIO_MAIL_FROM. În lipsa SMTP, alternativa locală folosește POETIO_MAIL_FROM cu /usr/sbin/sendmail. Testul tests/editions.cjs folosește o căsuță simulată.

## Cărți, materiale media și comunitate

Păstrează ordinea inițială a citatelor din js/data.js și adaugă citatele noi doar la final. Adresele publice și voturile folosesc această ordine. Nu reordona o bancă de întrebări în cursul zilei. Exportul EPUB și cele două coperte PNG se produc în browser pe pagina cărții. Imaginile de profil și poezie se convertesc prin FFmpeg și se păstrează în baza de date. Playerul video necesită directiva frame-src din configurația Nginx livrată. Campaniile se gestionează la /sponsors. Aprobarea editorială presupune că termenii au fost conveniți separat. Conturile Premium sunt gratuite, la cerere.

## Jurnalul de acces

Aplicația creează separat `data/access.db` cu retenție de 14 zile. Arhivele zilnice exclud acest jurnal și baza geografică. Pentru localizare instalează `python3-maxminddb` pentru `/usr/bin/python3` și descarcă ediția MMDB a [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite) (CC BY 4.0). Verifică suma de control publicată, decomprimă și înlocuiește atomic `/var/www/poemnest/dbip-city-lite.mmdb` cu fișierul lizibil de serviciu. Repetă la actualizarea lunară a datelor. Păstrează atribuirea către DB-IP în panoul de administrare. În lipsa bazei, tabelul rămâne disponibil cu locațiile necunoscute.
