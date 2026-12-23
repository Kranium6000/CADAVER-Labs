"use strict";
window.Locale=(()=>{
const sv=Object.fromEntries(`Versions|Versioner
Version history|Versionshistorik
Close versions|Stäng versioner
Name this iteration|Namn på denna iteration
Save version|Spara version
Restore version|Återställ version
Compare solids|Jämför geometri
Inspect|Inspektera
Model inspection|Modellinspektion
Inspect model|Inspektera modell
Close inspection|Stäng inspektion
Section position|Snittets position
Flip|Vänd
Open section · outline marks the cut. Preview only.|Öppet snitt · konturen markerar snittet. Endast förhandsvisning.
Exploded view|Sprängskiss
Separation|Separation
Disconnected mesh shells only. Export positions are unchanged.|Endast separata meshskal. Exportpositionerna ändras inte.
Print analysis|Utskriftsanalys
Sample wall thickness|Sampla väggtjocklek
Surface sampling is approximate; verify with your slicer.|Ytsamplingen är ungefärlig. Kontrollera i din slicer.
Print history|Utskriftshistorik
Record a print|Logga utskrift
View print history|Visa utskriftshistorik
Successful|Lyckad
Failed|Misslyckad
Test print|Testutskrift
What worked? What needs to change?|Vad fungerade? Vad behöver ändras?
Photo (optional)|Foto (valfritt)
Print photo|Foto från utskrift
Save print record|Spara utskriftslogg
Quick actions|Snabbkommandon
Search actions…|Sök kommandon…
↑ ↓ Navigate · Enter to run · Esc to close|↑ ↓ Navigera · Enter för att köra · Esc för att stänga
No matching action.|Inget matchande kommando.
Not previewed|Ej förhandsvisad
Render preview|Rendera förhandsvisning
Rendering preview…|Renderar förhandsvisning…
Wait for the version preview to finish.|Vänta tills versionsförhandsvisningen är klar.
saved versions|sparade versioner
Active|Aktiv
Reference|Referens
Imported source|Importerad källfil
Original source|Originalkälla
Local iteration|Lokal iteration
Restore this version to the workspace? Save a version first to keep your current edits.|Återställ versionen i arbetsytan? Spara en version först för att behålla nuvarande ändringar.
Discard unapplied code edits?|Kasta ej tillämpade kodändringar?
Version was not saved.|Versionen sparades inte.
Version saved locally.|Version sparad lokalt.
Select all parts before comparing versions.|Välj alla delar innan du jämför versioner.
Source changed|Källkoden ändrades
lines|rader
Wait for a complete preview.|Invänta en färdig förhandsvisning.
Mesh too large for interactive separation.|Meshen är för stor för interaktiv separation.
connected shells|sammanhängande skal
Only one connected shell. No separate parts to explode.|Bara ett sammanhängande skal. Inga separata delar att flytta.
Too many disconnected shells.|För många separata skal.
triangles|trianglar
open edges|öppna kanter
non-manifold edges|icke-manifoldkanter
degenerate triangles|degenererade trianglar
No complete preview.|Ingen färdig förhandsvisning.
Mesh too large for topology inspection.|Meshen är för stor för topologiinspektion.
Mesh too large for wall sampling.|Meshen är för stor för väggsampling.
Sampling walls…|Samplar väggar…
Smallest sampled wall|Minsta samplade vägg
samples with a hit|samplingar med träff
No opposite surface found in the samples.|Ingen motstående yta hittades i samplingarna.
Import project package|Importera projektpaket
Import package|Importera paket
Export project package|Exportera projektpaket
Project package saved|Projektpaket sparat
Save workspace|Spara arbetsyta
Open a project and finish the current operation.|Öppna ett projekt och avsluta pågående arbete.
Print record was not saved.|Utskriftsloggen sparades inte.
Print record saved.|Utskriftslogg sparad.
No prints recorded yet.|Inga utskrifter loggade ännu.
Choose a photo under 15 MB.|Välj ett foto under 15 MB.
Photo is too detailed. Choose a smaller image.|Fotot är för detaljerat. Välj en mindre bild.
Recent projects|Senaste projekt
Browse all projects →|Visa alla projekt →
Search projects or labels|Sök projekt eller etiketter
All projects|Alla projekt
Favorites|Favoriter
Favorite|Favorit
Add to favorites|Lägg till i favoriter
Remove from favorites|Ta bort från favoriter
Added to favorites.|Tillagt i favoriter.
Removed from favorites.|Borttaget från favoriter.
Last edited|Senast ändrad
Project filter|Projektfilter
Sort projects|Sortera projekt
Project layout|Visningsläge
Grid view|Rutnätsvy
List view|Listvy
Project library|Projektbibliotek
Selected project|Valt projekt
Current project|Aktuellt projekt
Saved locally|Sparat lokalt
Open project →|Öppna projekt →
Return to project →|Tillbaka till projektet →
Close projects|Stäng projektvyn
Labels|Etiketter
For finding projects|För att hitta projekt
Add label|Lägg till etikett
Remove label|Ta bort etikett
Labels saved.|Etiketter sparade.
This label already exists.|Etiketten finns redan.
Six labels maximum|Högst sex etiketter
Use up to six labels of 1–24 characters.|Använd högst sex etiketter med 1–24 tecken.
Use up to six project labels|Använd högst sex projektetiketter
Labels must contain 1–24 characters|Etiketter ska innehålla 1–24 tecken
Duplicate project label|Duplicerad projektetikett
Invalid project label|Ogiltig projektetikett
Invalid project labels|Ogiltiga projektetiketter
Rename project|Byt projektnamn
Save name|Spara namn
Undo archive|Ångra arkivering
Clear search|Rensa sökning
No projects yet|Inga projekt än
No favorite projects yet.|Inga favoritprojekt än.
No archived projects.|Inga arkiverade projekt.
Start a project or open an existing SCAD file.|Starta ett projekt eller öppna en befintlig SCAD-fil.
Try another name or label.|Sök på ett annat namn eller en annan etikett.
Select a project and use the star to mark it as a favorite.|Välj ett projekt och tryck på stjärnan för att göra det till en favorit.
Archived projects stay on disk and can be restored here.|Arkiverade projekt finns kvar på disken och kan återställas här.
active|aktiva
favorites|favoriter
archived|arkiverade
projects|projekt
File|Fil
Measure the displayed model|Mät modellen som visas
Measure model|Mät modell
Measure|Mät
Remove|Ta bort
Type|Typ
Edit|Redigera
Model measurement|Modellmätning
Close measurement|Stäng mätning
Measurement type|Mättyp
Distance · 2 points|Avstånd · 2 punkter
Angle · 3 points|Vinkel · 3 punkter
Circle diameter · 3 points|Cirkeldiameter · 3 punkter
Distance|Avstånd
Angle|Vinkel
Circle diameter|Cirkeldiameter
Measures the STL surface, not the original analytic CAD geometry. Shift + left drag to orbit while selecting.|Mäter STL-ytan, inte den analytiska CAD-geometrin. Skift + vänsterdrag för att rotera under mätningen.
Start over|Börja om
Save measurement|Spara mått
Library|Bibliotek
Measurement library|Måttbibliotek
Reference measurements|Referensmått
Measurement sources|Måttkällor
Reference measurements can be included in Codex requests. Model measurements are local snapshots, not design requirements.|Referensmått kan inkluderas i begäran till Codex. Modellmått är lokala ögonblicksbilder, inte konstruktionskrav.
Model snapshots|Modellmått
Model snapshot|Modellmått vid mättillfället
Snapshot parameters|Parametrar vid mätningen
Add reference|Lägg till referensmått
Add confirmed checklist|Lägg till bekräftade checklistemått
Value with units|Värde med enhet
Name|Namn
Source or note (optional)|Källa eller anteckning (valfritt)
Include in Codex requests|Inkludera i begäran till Codex
Included|Inkluderade
Save selected text as measurement|Spara markerad text som mått
No reference measurements yet.|Inga referensmått än.
No saved model measurements yet. Measure in the viewport to add one.|Inga sparade modellmått. Mät i 3D-vyn för att lägga till ett.
Remove this saved measurement?|Ta bort det sparade måttet?
Measurement removed.|Måttet har tagits bort.
Edit measurement|Redigera mått
Save model snapshot|Spara modellmått
Measurement library is full. Remove an entry first.|Måttbiblioteket är fullt. Ta bort ett mått först.
Enter a name and a value with units.|Ange ett namn och ett värde med enhet.
Saving measurements…|Sparar mått…
Measurement saved.|Måttet sparat.
Measurements not saved|Måtten kunde inte sparas
Measurements added|Mått tillagda
No new measurements to add.|Inga nya mått att lägga till.
Confirmed checklist|Bekräftad checklista
Wait for a finished model. Turn off Section and Diff.|Vänta på färdig modell. Stäng av snitt och jämförelseläge.
Select the first arm.|Välj första vinkelbenet.
Select the angle vertex.|Välj vinkelns hörn.
Select the second arm.|Välj andra vinkelbenet.
Select three points on the same circular rim.|Välj tre punkter på samma cirkulära kant.
Select another point on the rim.|Välj en andra punkt på kanten.
Select a third well-spaced point.|Välj en tredje punkt med bra avstånd.
Points are too close or unsuitable. Select again.|Punkterna ligger för nära eller är olämpliga. Välj igen.
Three-point estimate · not automatic feature recognition.|Trepunktsuppskattning · inte automatisk identifiering.
Angle at the second point.|Vinkeln vid den andra punkten.
Measurement ready. Orbit, save it or start over.|Mått klart. Rotera modellen, spara måttet eller börja om.
Select a measurement in the transcript or instructions first.|Markera ett mått i transkriptionen eller instruktionerna först.
Video transcript / instructions|Videotranskription / instruktioner
e.g. Overall width|t.ex. Total bredd
e.g. 32.5 mm|t.ex. 32,5 mm
e.g. Caliper, video timestamp or drawing|t.ex. Skjutmått, tidskod eller ritning
Analyze sends your brief, notes, included reference measurements and selected photos to Codex. You’ll review the questions before a model is created.|Beskrivning, anteckningar, inkluderade referensmått och valda foton skickas till Codex. Frågorna granskas innan modellen skapas.
Add a brief, notes, measurements or a checked photo first.|Lägg till en beskrivning, anteckningar, mått eller ett valt foto först.
Search projects|Sök projekt
Archived only|Endast arkiverade
No matching projects.|Inga matchande projekt.
Manage projects|Hantera projekt
Display name|Visningsnamn
Renaming here does not move the SCAD file.|Namnbytet flyttar eller ändrar inte SCAD-filen.
Rename|Byt namn
Duplicate saved project|Duplicera sparat projekt
Archive|Arkivera
Archived|Arkiverat
Restore from archive|Återställ från arkiv
Choose a valid project name.|Välj ett giltigt projektnamn.
Copy saved source, variants, history and references? Local workspace changes are not copied.|Kopiera sparad källfil, varianter, historik och underlag? Lokala ändringar i arbetsytan kopieras inte.
Saving project catalog…|Sparar projektlistan…
Project catalog unavailable.|Projektlistan är inte tillgänglig.
Project file is missing|Projektfilen saknas
Saved project copied.|Sparat projekt kopierat.
Project restored.|Projekt återställt.
Project archived. Files are unchanged.|Projekt arkiverat. Filerna är oförändrade.
Display name saved.|Visningsnamnet sparat.
Saving workspace…|Sparar arbetsytan…
Workspace saved|Arbetsytan sparad
Workspace restored|Arbetsytan återställd
Source or history changed. Previous recovery was kept at:|Källfilen eller historiken har ändrats. Tidigare återställning finns kvar på:
Previous recovery backup|Tidigare återställningskopia
Workspace not saved|Arbetsytan kunde inte sparas
The workspace could not be saved. Switch projects anyway?|Arbetsytan kunde inte sparas. Byta projekt ändå?
Check response / retry|Kontrollera svar / försök igen
No saved response found. Review the request before sending again.|Inget sparat svar hittades. Granska begäran innan du skickar igen.
Opening project|Öppnar projekt
Saving current project…|Sparar aktuellt projekt…
Saving your notes before switching projects.|Sparar dina anteckningar innan projektet byts.
Finishing current preview…|Slutför aktuell förhandsvisning…
Waiting for the previous OpenSCAD operation to finish.|Väntar på att den föregående OpenSCAD-åtgärden ska bli klar.
Selecting and reading project…|Väljer och läser projekt…
Choose a file or cancel in the file picker.|Välj en fil eller avbryt i filväljaren.
Reading project…|Läser projekt…
Loading the SCAD source and saved variants.|Läser SCAD-koden och sparade varianter.
Loading project details…|Läser projektinformation…
Restoring notes, references and version history.|Återställer anteckningar, underlag och versionshistorik.
Rendering 3D preview…|Renderar 3D-förhandsvisning…
OpenSCAD is calculating the model. Larger models can take a while.|OpenSCAD beräknar modellen. Större modeller kan ta en stund.
Loading preview mesh…|Läser in förhandsvisningen…
Receiving the geometry from OpenSCAD.|Tar emot geometrin från OpenSCAD.
Preparing viewport…|Förbereder 3D-vyn…
Building the model preview and applying your appearance settings.|Bygger förhandsvisningen och tillämpar dina utseendeinställningar.
Saving session before restart…|Sparar sessionen före omstart…
Verifying installer…|Verifierar installationsfilen…
Preparing restart…|Förbereder omstart…
Preparing update…|Förbereder uppdatering…
Restarting CADAVER Labs…|Startar om CADAVER Labs…
Request cancelled|Begäran avbruten
Cancel request|Avbryt begäran
Connecting to ChatGPT…|Ansluter till ChatGPT…
Preparing request…|Förbereder begäran…
Checking Codex response…|Kontrollerar Codex-svaret…
Saving response…|Sparar svaret…
Cancelling request…|Avbryter begäran…
Waiting for cancellation confirmation…|Väntar på bekräftelse av avbrytning…
Could not confirm cancellation. Try again.|Kunde inte bekräfta avbrytningen. Försök igen.
Finishing the response. Cancellation is no longer available.|Slutför svaret. Det går inte längre att avbryta.
The model stays unchanged until a response is saved.|Modellen förblir oförändrad tills ett svar sparas.
Request cancelled. Your draft is unchanged.|Begäran avbruten. Ditt utkast är oförändrat.
Codex timed out. Your draft is unchanged. Try again.|Codex svarade inte i tid. Ditt utkast är oförändrat. Försök igen.
Codex disconnected. Your draft is unchanged. Reconnect and try again.|Anslutningen till Codex bröts. Ditt utkast är oförändrat. Anslut igen och försök på nytt.
Version saved. OpenSCAD is building the preview.|Versionen har sparats. OpenSCAD skapar förhandsvisningen.
Dimensions and assumptions|Mått och antaganden
Edited by you|Ändrat av dig
Measured|Uppmätt
Target|Önskat mått
Estimated|Uppskattat
Assumption|Antagande
I have checked the values and assumptions|Jag har granskat värdena och antagandena
Check the details before generating|Granska uppgifterna innan du skapar modellen
Enter a value including units|Ange ett värde med enhet
Bone fragments|Benfragment
Dust particles|Dammpartiklar
Smoke density|Röktäthet
Smoke size|Rökstorlek
Turbulence|Turbulens
Air resistance|Luftmotstånd
Lifetime|Livslängd
Impact strength|Slagstyrka
Spring stiffness|Fjäderstyvhet
Damping|Dämpning
Frizz density|Fibertäthet
Preparing mesh|Förbereder modell
Checking GitHub…|Söker på GitHub…
Up to date|Du har den senaste versionen
Downloaded and verified|Hämtad och verifierad
Update available|Uppdatering tillgänglig
Downloading…|Hämtar…
Checking checksum…|Kontrollerar kontrollsumma…
Cannot reach public releases. Check network and GitHub access.|Kunde inte hämta versioner. Kontrollera nätverket och åtkomsten till GitHub.
Finish the current operation first.|Slutför den pågående åtgärden först.
Session ended. Reopen CADAVER.|Sessionen har avslutats. Öppna CADAVER igen.
Turn off Section before measuring|Stäng av Snitt innan du mäter
Source file unavailable|Källfilen är inte tillgänglig
No solid difference detected|Ingen skillnad i volym hittades
Difference · + Added / − Removed|Skillnad · + Tillagt / − Borttaget
Exit Diff to export the current model|Avsluta jämförelsen för att exportera aktuell modell
Exit Diff to inspect the model|Avsluta jämförelsen för att granska modellen
Exit Diff to export|Avsluta jämförelsen för att exportera
Could not save effects settings|Kunde inte spara effektinställningarna
Impact needs an idle solid up to 100k triangles, motion enabled and inspection modes off.|För nedslag behövs en stillastående modell med högst 100 000 trianglar. Slå på rörelse och stäng av granskningslägen.
Select a finished solid with Section and Diff off.|Välj en färdig modell och stäng av snitt och jämförelse.
Choose the slicer executable on first use. Shift-click to change.|Välj slicerns programfil första gången. Skiftklicka för att byta.
Opening direct session…|Startar direktanslutning…
Pairing timed out. Restart Capture or use local HTTP.|Tiden för parkoppling gick ut. Starta om Capture eller använd lokal HTTP.
HTTPS unavailable. Retry with Stop → Capture, or choose local HTTP.|HTTPS är inte tillgängligt. Avsluta sessionen och öppna Capture igen eller välj lokal HTTP.
Generate your first draft in References to unlock this step.|Skapa ett första utkast i Underlag för att låsa upp steget.
Wait for the current operation.|Vänta tills åtgärden är klar.
Choose a new .scad filename|Välj ett nytt .scad-filnamn
Choose a new writable filename|Välj ett nytt filnamn i en skrivbar mapp
Generate a first draft in References.|Skapa ett första utkast i Underlag.
Create the first parametric model from the approved brief and checklist.|Skapa den första parametriska modellen från den godkända beskrivningen och checklistan.
Revise the current model using the approved brief and checklist.|Uppdatera modellen enligt den godkända beskrivningen och checklistan.
System default|Systemspråk
Export anyway?|Exportera ändå?
Settings|Inställningar
General|Allmänt
Interface language|Gränssnittsspråk
System default follows Windows. Spoken language is set separately in Review video.|Systemstandard följer Windows. Talspråk väljs separat under Granska video.
Printing|Utskrift
Default printer|Standardskrivare
Printer|Skrivare
Custom printer|Egen skrivare
Printer & fit|Skrivare och passform
Build volume in millimetres|Byggvolym i millimeter
Slicer|Slicer
Default slicer|Standardslicer
Other slicer|Annan slicer
Choose application…|Välj program…
Choose an application now or at first launch.|Välj program nu eller när du öppnar slicern första gången.
Choose the installed .exe once per slicer. After export, Labs opens the last STL. Select the matching printer and check the layers in your slicer.|Välj installerad .exe-fil en gång per slicer. Efter export kan du öppna den senaste STL-filen. Välj rätt skrivare och kontrollera lagren i slicern.
Use as defaults|Använd som standard
Print settings|Utskriftsinställningar
Defaults saved|Standardval sparade
Could not save settings.|Kunde inte spara inställningarna.
Open in slicer|Öppna i slicer
Too large on|För stor längs
Within build volume|Ryms i byggvolymen
Enter a build size from 1 to 10000 mm. Reset to 250 mm.|Ange ett mått från 1 till 10000 mm. Måttet återställdes till 250 mm.
Appearance|Utseende
Bone|Ben
Polished bone|Polerat ben
Carved bone|Karvat ben
Carving depth|Skärdjup
Patina in recesses|Patina i fördjupningar
Visual bevel|Visuell fasning
Bone detail|Benstruktur
Pore depth|Pordjup
Fibre strength|Fiberstyrka
Light scattering|Ljusspridning
Render quality|Renderingskvalitet
Minimum|Minimum
Low|Låg
Medium|Medel
Balanced|Balanserad
High|Hög
Live character raster. Move right to restore the solid.|Modellen visas som ASCII. Dra åt höger för att återställa ytan.
Basic lighting and solid geometry.|Enkel belysning och solid geometri.
Adds basic shadows and material gloss.|Lägger till enkla skuggor och materialglans.
Adds surface detail, bevels, studio reflections and soft shadows.|Lägger till ytstruktur, fasning, studioreflexer och mjuka skuggor.
Adds contact shadows and four refinement samples.|Lägger till kontaktskuggor och fyra delbilder.
Adds light scattering, fragments and six refinement samples.|Lägger till ljusspridning, fragment och sex delbilder.
All effects available, including dust, fine fibres and eight refinement samples.|Alla effekter tillgängliga, inklusive damm, fina fibrer och åtta delbilder.
Studio angle|Ljusvinkel
Contact shadows|Kontaktskuggor
Refine when still|Förfina stillastående bild
Soft shadows|Mjuka skuggor
Surface detail and lighting only affect the preview.|Ytstruktur och belysning påverkar bara förhandsvisningen.
Reset appearance|Återställ utseendet
Motion & dust|Rörelse och damm
Take the 4-step tour|Visa guiden i fyra steg
Skip|Hoppa över
Back|Tillbaka
Next|Nästa
Done|Klar
Start with one sentence. Say what the part should do and where it needs to fit. Save the project to continue.|Börja med en mening. Beskriv delens funktion och var den ska passa. Spara projektet för att fortsätta.
Example · A shallow tray with two compartments for my desk.|Exempel · En låg låda med två fack till skrivbordet.
Add notes or capture photos and video. Review the transcript and copy useful instructions into Notes. Analyze sends the brief, notes and checked photos to Codex.|Skriv anteckningar eller ta bilder och spela in video. Granska texten och kopiera instruktionerna till Anteckningar. Vid analys skickas beskrivning, anteckningar och valda foton till Codex.
Check dimensions and assumptions, then answer the open questions before generating.|Kontrollera mått och antaganden och besvara frågorna innan du skapar modellen.
Adjust parameters locally, or mark a point and describe a change. Preview request shows what will go to Codex.|Justera parametrar lokalt eller markera en punkt och beskriv en ändring. Granska förfrågan visar vad som skickas till Codex.
Check the new version in the viewport. Version History lets you return to an earlier design.|Granska den nya versionen i 3D-vyn. I versionshistoriken kan du gå tillbaka till en tidigare modell.
Choose your printer and check the size and overhangs. Export the selected parts as STL files, then open the last file in your slicer.|Välj skrivare och kontrollera storlek och överhäng. Exportera valda delar som STL-filer och öppna den sista i slicern.
Confirm the printer, orientation, supports and layer preview before printing.|Kontrollera skrivare, orientering, stöd och lager innan du skriver ut.
Language|Språk
Brief|Beskrivning
References|Underlag
Design|Design
New|Nytt
New project|Nytt projekt
Import .scad|Importera .scad
Open the original .scad file in place without copying it.|Öppnar .scad-filen på sin ursprungliga plats utan att kopiera den.
Open an existing SCAD|Öppna befintlig SCAD
Tools|Verktyg
Code|Kod
Hide panel|Dölj panel
Show panel|Visa panel
Hide panel · Tab|Dölj panel · Tab
Updates|Uppdateringar
Export STL|Exportera STL
Close|Stäng
Check at startup|Sök vid start
Download automatically|Hämta automatiskt
Include experimental releases|Inkludera testversioner
Check now|Sök nu
Update & Restart|Uppdatera och starta om
What are we making?|Vad ska vi bygga?
Project brief|Projektbeskrivning
Describe the part, what it attaches to and what it should do. You can add photos and exact dimensions next.|Beskriv delen, var den ska sitta och vad den ska göra. I nästa steg kan du lägga till foton och exakta mått.
I need a new handle for a wardrobe key. Keep the metal shaft and clamp it between two printed halves.|Jag behöver ett nytt grepp till en garderobsnyckel. Behåll metallskaftet och kläm fast det mellan två utskrivna halvor.
Projects|Projekt
＋ New project|＋ Nytt projekt
Project name|Projektnamn
Suggested from your brief|Föreslås utifrån beskrivningen
Your projects will appear here.|Dina projekt visas här.
Choose where to save your project next. The filename becomes the project name.|Välj var du vill spara projektet i nästa steg. Filnamnet blir projektets namn.
Project unavailable. Locate the file using Import .scad.|Projektet är inte tillgängligt. Leta upp filen med Importera .scad.
Discard this unsaved brief?|Kasta den osparade beskrivningen?
Enter a project name.|Ange ett projektnamn.
Continue →|Fortsätt →
Save & continue →|Spara och fortsätt →
Continue to References →|Fortsätt till underlag →
Next, choose a filename for your new SCAD project. You can reopen it later with Import .scad.|Välj ett filnamn för ditt nya SCAD-projekt i nästa steg. Du kan öppna det igen med Importera .scad.
Your brief and notes are stored locally for this file.|Beskrivningen och anteckningarna sparas lokalt för den här filen.
Describe the part in one sentence to continue.|Beskriv delen med en mening för att fortsätta.
Choose a new .scad filename to continue. Your description is still here.|Välj ett nytt .scad-filnamn för att fortsätta. Beskrivningen finns kvar.
Edit brief|Ändra beskrivning
01 · Collect|01 · Samla underlag
02 · Review|02 · Granska
03 · Confirm details|03 · Bekräfta detaljer
Photos & video|Foton och video
Capture with phone ↗|Använd mobilen ↗
Notes & measurements|Anteckningar och mått
Add known measurements, tolerances or assembly requirements.|Ange kända mått, toleranser eller monteringskrav.
Optional. Scan a QR code to add references, or continue with just your brief.|Valfritt. Skanna QR-koden för att lägga till underlag eller fortsätt med bara beskrivningen.
Open Review video and add the instructions to Notes. Videos are not included automatically.|Öppna Granska video och lägg till instruktionerna i anteckningarna. Videor tas inte med automatiskt.
Ready for questions?|Redo för frågor?
Check the summary and answer each question. You can type a value or choose an option.|Granska sammanfattningen och besvara frågorna. Skriv ett värde eller välj ett alternativ.
Analyze references →|Analysera underlag →
Analyze again|Analysera igen
Reviewing…|Granskar…
Reviewing references…|Granskar underlag…
Checklist|Checklista
Ready to generate · No open questions|Redo att skapa · Alla frågor besvarade
No review yet.|Ingen granskning ännu.
Your answer|Ditt svar
Let AI decide|Låt AI välja
Generate shares your answers, references, current code and parameters with Codex.|När du skapar modellen delas svar, underlag, aktuell kod och parametrar med Codex.
Generate first draft →|Skapa första utkastet →
Creating model…|Skapar modell…
Generating model…|Skapar modell…
Revise design →|Ändra modell →
References changed. Analyze again to refresh the checklist. Matching answers will be restored.|Underlaget har ändrats. Analysera igen för att uppdatera checklistan. Svar på oförändrade frågor behålls.
Add a brief, notes or a checked photo first.|Lägg till en beskrivning, anteckningar eller ett markerat foto först.
Apply your code changes in Design first.|Tillämpa kodändringarna i Design först.
Answer the highlighted question or choose Let AI decide.|Besvara den markerade frågan eller välj Låt AI välja.
01 · Check the model|01 · Kontrollera modellen
02 · Export|02 · Exportera
03 · Slice & print|03 · Förbered och skriv ut
Print notes|Utskriftsanteckningar
Layer height|Lagerhöjd
Local reminders only. Set both values in the slicer.|Endast lokala påminnelser. Ange båda värdena i slicern.
Select at least one part above.|Välj minst en del ovan.
Choose where to save your STL. You can open it in the slicer after export.|Välj var du vill spara STL-filen. Efter export kan du öppna den i slicern.
Choose a filename for each part. The slicer shortcut opens only the last exported STL.|Välj ett filnamn per del. Genvägen till slicern öppnar bara den senast exporterade STL-filen.
Saved. Open the last exported STL in your slicer, check the layer preview and start the print there.|Sparat. Öppna den senaste STL-filen i slicern, granska lagren och starta utskriften där.
Updating print checks…|Kontrollerar utskriften…
No printable preview. Check the selected parts or return to Design.|Ingen utskrivbar förhandsvisning. Kontrollera valda delar eller gå tillbaka till Design.
Export again|Exportera igen
Save STL…|Spara STL…
← Back to Design|← Tillbaka till Design
Open in Anycubic Slicer Next|Öppna i Anycubic Slicer Next
Chat|Chatt
Parameters|Parametrar
Project|Projekt
Adjust dimensions in Parameters or mark a point and describe a change. Continue to Final Form when ready.|Justera måtten under Parametrar eller markera en punkt och beskriv ändringen. Gå till Final Form när du är klar.
Local project|Lokalt projekt
Sign in with ChatGPT|Logga in med ChatGPT
Check sign-in|Kontrollera inloggning
Sign in for AI features, or check an existing session.|Logga in för AI-funktioner eller kontrollera din inloggning.
Finish sign-in in your browser, then click Check.|Slutför inloggningen i webbläsaren och klicka på Kontrollera inloggning.
ChatGPT connected|ChatGPT anslutet
Not signed in|Inte inloggad
Version History|Versionshistorik
Review references|Granska underlag
＋ Pick a point|＋ Välj punkt
＋ Mark point|＋ Markera punkt
Click a surface · Cancel|Klicka på en yta · Avbryt
Remove point|Ta bort punkt
Describe a change, e.g. move point 1 inwards by 2 mm.|Beskriv en ändring, t.ex. flytta punkt 1 inåt 2 mm.
Send shares the message, brief, notes, checklist, SCAD, parameters, marked points and checked photos with Codex.|När du skickar delas meddelande, beskrivning, anteckningar, checklista, SCAD, parametrar, markerade punkter och valda foton med Codex.
Edit dimensions locally in Parameters. For a design change, describe it below and send it to Codex. Check the result before Final Form.|Justera mått lokalt under Parametrar. Beskriv en ändring nedan och skicka den till Codex. Granska resultatet före Final Form.
Includes current SCAD, parameters, project notes and checklist. Only checked photos and marked points are attached.|Aktuell SCAD-kod, parametrar, projektanteckningar och checklista ingår. Bara valda foton och markerade punkter bifogas.
Preview request|Granska förfrågan
Next Codex request|Nästa förfrågan till Codex
Preview only. This sends nothing. Video and audio stay local. Text copied from a video is included in your message or notes.|Inget skickas när du granskar. Video och ljud stannar på datorn. Text som kopierats från video följer med i meddelandet eller anteckningarna.
Codex can also use earlier messages in this project thread.|Codex kan också använda tidigare meddelanden i projektets tråd.
Your message|Ditt meddelande
Base version|Utgångsversion
Original|Original
Project notes|Projektanteckningar
Summary|Sammanfattning
Marked points (mm)|Markerade punkter (mm)
Checked photos|Valda foton
Photo preview unavailable.|Fotot kan inte förhandsvisas.
Not sent|Inte skickat
Wait for rendering to finish, then send again.|Vänta tills renderingen är klar och skicka igen.
Turn off Diff, then send again.|Stäng av Diff och skicka igen.
Sending…|Skickar…
No model returned. Your draft is still here.|Ingen modell returnerades. Ditt utkast finns kvar.
Codex returned identical code. Your message is still here. Review the reply above.|Codex returnerade identisk kod. Ditt meddelande finns kvar. Läs svaret ovan.
Version saved. Could not display it.|Versionen sparades men kunde inte visas.
Ask Codex|Fråga Codex
Describe your change|Beskriv ändringen
Example · Make the opening 2 mm wider. Keep the outside dimensions.|Exempel · Gör öppningen 2 mm bredare. Behåll yttermåtten.
Use Parameters for local edits. When the preview looks right, choose Final Form.|Ändra mått lokalt under Parametrar. Välj Final Form när du är nöjd med förhandsvisningen.
View version|Visa version
Request in progress|Förfrågan pågår
No new version|Ingen ny version
Version saved|Version sparad
Preview failed|Förhandsvisningen misslyckades
Check Version History|Kontrollera versionshistoriken
Unsuccessful requests|Misslyckade förfrågningar
Reuse message|Återanvänd meddelandet
Replace your current draft?|Ersätta ditt utkast?
No confirmed result. Check Version History before sending again.|Inget bekräftat resultat. Kontrollera versionshistoriken innan du skickar igen.
Codex returned identical code. Edit your request and try again.|Codex returnerade identisk kod. Ändra din förfrågan och försök igen.
Codex finished without a readable response. Try again.|Codex avslutades utan ett läsbart svar. Försök igen.
Photos|Foton
Points|Punkter
Request failed|Förfrågan misslyckades
Send to Codex ↗|Skicka till Codex ↗
Try offline|Testa offline
Waiting for Codex…|Väntar på Codex…
Preparing local example…|Förbereder lokalt exempel…
Describe a change before sending.|Beskriv en ändring innan du skickar.
Apply or discard your code edits first.|Tillämpa eller ångra kodändringarna först.
Finish the current preview first.|Vänta tills förhandsvisningen är klar.
Effects|Effekter
Test Impact|Testa nedslag
Loop Preview|Upprepa förhandsvisning
Preview speed|Hastighet
Flex on release|Fjädring vid släpp
Impact dust|Damm vid nedslag
Fragments|Fragment
ASCII marks|ASCII-tecken
Filament frizz|Filamentfibrer
Off|Av
Section|Snitt
Finish|Yta
Matte|Matt
Satin|Halvmatt
Light|Ljus
Color|Färg
Overhangs > 45°|Överhäng > 45°
Print check|Utskriftskontroll
Grid · 10 / 50 mm|Rutnät · 10 / 50 mm
Perspective|Perspektiv
Orthographic|Ortografisk
Left drag · Orbit / Right drag · Pan / Wheel · Zoom / Shift + right drag · Light|Vänsterdrag · Rotera / Högerdrag · Panorera / Hjul · Zooma / Skift + högerdrag · Ljus
Click a face to align|Klicka på en sida för att rikta in vyn
Measure two points|Mät mellan två punkter
Select first point|Välj första punkten
Select second point|Välj andra punkten
Fit|Anpassa
Wireframe|Trådmodell
Transparent|Genomskinlig
Drag to preview. Release to render. Shift for fine adjustment.|Dra för att förhandsvisa. Släpp för att rendera. Håll Skift för finjustering.
Undo|Ångra
Redo|Gör om
Undo · Ctrl Z|Ångra · Ctrl Z
Redo · Ctrl Y|Gör om · Ctrl Y
Pin A|Fäst A
Pin current parameters as reference|Fäst aktuella parametrar som referens
Swap current and reference|Växla mellan aktuellt läge och referens
+ Added · − Removed|+ Tillagt · − Borttaget
Diff|Skillnad
Exit diff|Avsluta jämförelse
Reset Defaults|Återställ
Save variant|Spara variant
Variant name|Variantnamn
Replace variant?|Ersätt varianten?
Variant saved · parameter values only|Variant sparad · endast parametervärden
File changed · Reload|Filen har ändrats · Läs in igen
Reload from disk? Unsaved edits and history will be discarded.|Läs in filen igen? Osparade ändringar och historik går förlorade.
Apply to preview|Förhandsvisa ändringar
Original file stays untouched|Originalfilen ändras inte
Rendering…|Renderar…
Rendering full resolution…|Renderar i full upplösning…
Preview unavailable|Förhandsvisning saknas
No difference|Ingen skillnad
Cancelled|Avbrutet
Select a part|Välj en del
Sent to slicer|Skickat till slicern
Sent to slicer. Review orientation, material and layers there before printing.|Skickat till slicern. Kontrollera riktning, material och lager där före utskrift.
Scan with your phone|Skanna med mobilen
Open Camera and scan this code. Choose a photo or video, then tap Send on your phone.|Öppna kameran och skanna koden. Välj ett foto eller en video och tryck på Skicka på mobilen.
Same Wi-Fi · 10 minutes · 24 uploads. Keep the QR code private.|Samma wifi · 10 minuter · 24 uppladdningar. Dela inte QR-koden.
Keep connected|Behåll anslutningen
End session|Avsluta session
Use local HTTP|Använd lokal HTTP
Use HTTPS|Använd HTTPS
Starting…|Startar…
Checking HTTPS…|Kontrollerar HTTPS…
Starting local HTTP…|Startar lokal HTTP…
Scan for HTTPS · PeerJS handles pairing. Files go directly to this PC.|Skanna för HTTPS · PeerJS kopplar ihop enheterna. Filer skickas direkt till den här datorn.
Review video|Granska video
1 · Check frames and transcript|1 · Kontrollera bilder och transkribering
Click frames to include or exclude them. Check the spoken measurements below. Click a timestamp to preview the closest frame.|Klicka på bilder för att välja eller välja bort dem. Kontrollera de upplästa måtten nedan. Klicka på en tidsstämpel för att visa närmaste bild.
Transcript · edit uncertain measurements here|Transkribering · korrigera osäkra mått här
Spoken language|Talat språk
Auto-detect|Identifiera automatiskt
Transcribe locally|Transkribera lokalt
Draft instructions with Codex →|Skapa instruktioner med Codex →
Drafting sends the transcript and selected frames to Codex. Audio stays on this PC.|Transkriberingen och valda bilder skickas till Codex. Ljudet stannar på datorn.
2 · Add instructions to your project|2 · Lägg till instruktioner i projektet
Use transcript instead|Använd transkriberingen i stället
Editable instructions|Redigerbara instruktioner
Add to message|Lägg till i meddelandet
Add to notes|Lägg till i anteckningarna
Generating model with Codex…|Skapar modell med Codex…
Revising model with Codex…|Ändrar modell med Codex…
Saving model…|Sparar modellen…
Rendering 3D preview…|Renderar 3D-förhandsvisning…
Connect ChatGPT|Anslut ChatGPT
More options|Fler alternativ
Disconnect ChatGPT|Koppla från ChatGPT
Could not disconnect. Try again.|Kunde inte koppla från. Försök igen.
Codex returned empty model code. Your original is unchanged. Try generating again.|Codex returnerade tom modellkod. Originalet är oförändrat. Försök igen.
The generated model exceeds the code size limit. Your original is unchanged. Try a simpler design.|Modellkoden är för stor. Originalet är oförändrat. Prova en enklare design.
The generated code triggered the external file check. Your original is unchanged. Ask Codex for a single SCAD file without imports.|Kontrollen av externa filer stoppade modellkoden. Originalet är oförändrat. Be Codex skapa en enda SCAD-fil utan importer.
Checking ChatGPT…|Kontrollerar anslutningen till ChatGPT…
Working without ChatGPT|Arbetar utan ChatGPT
Continue without ChatGPT|Fortsätt utan ChatGPT
ChatGPT check timed out.|Anslutningskontrollen tog för lång tid.
Sign in with ChatGPT, then try again. You can also continue with local tools.|Logga in med ChatGPT och försök igen. Du kan också fortsätta med lokala verktyg.
Could not reach ChatGPT. Check your connection and try again, or continue with local tools.|Kunde inte nå ChatGPT. Kontrollera anslutningen och försök igen eller fortsätt med lokala verktyg.
Finish signing in in your browser, then try again.|Slutför inloggningen i webbläsaren och försök igen.
Could not start sign-in. Try again or continue with local tools.|Kunde inte starta inloggningen. Försök igen eller fortsätt med lokala verktyg.
Preparing audio on this PC…|Förbereder ljudet på den här datorn…
Transcript editing and drafting unlock when transcription finishes. You can select frames or write instructions below.|När transkriberingen är klar kan du redigera texten och skapa ett utkast. Under tiden kan du välja bildrutor eller skriva instruktioner nedan.
Editing is paused while Codex uses your transcript and selected frames.|Redigeringen är pausad medan Codex bearbetar texten och de valda bildrutorna.
Type transcript instead|Skriv texten själv
Manual entry · Any pending transcription result will be ignored.|Manuell inmatning · Resultatet från den pågående transkriberingen ignoreras.
Transcribing locally…|Transkriberar lokalt…
Drafting instructions in Codex…|Codex skapar instruktioner…
Replace your edited transcript?|Ersätt den redigerade transkriberingen?
Replace the current instructions with the transcript?|Ersätt nuvarande instruktioner med transkriberingen?
No speech found. Enter the measurements manually.|Inget tal hittades. Ange måtten manuellt.
Frames only · type the measurements and instructions above.|Endast bilder · skriv mått och instruktioner ovan.
Take photo|Ta foto
Photo library|Bildbibliotek
Record video|Spela in video
Choose video|Välj video
Choose a photo or video. Use trusted Wi-Fi only.|Välj ett foto eller en video. Använd bara betrodda wifi-nät.
Connecting to your PC…|Ansluter till datorn…
Connected · Choose a photo or video to send to your PC.|Ansluten · Välj ett foto eller en video att skicka till datorn.
Notes for this photo…|Anteckningar för fotot…
Enter the measured value in mm, then drag on the photo. Tap a line to edit its value.|Ange måttet i mm och dra på bilden. Tryck på en linje för att ändra måttet.
Enter the dimension in mm.|Ange måttet i mm.
Length|Längd
Depth|Djup
Diameter|Diameter
Radius|Radie
Circle|Cirkel
Arrow|Pil
Send to PC|Skicka till datorn
Save a copy|Spara en kopia
Sending to PC…|Skickar till datorn…
Saved to References. On your PC, check the photo to include it in the next request.|Sparat i Underlag. Markera fotot på datorn för att ta med det i nästa fråga.
Up to 5 min · 2 GB. Say dimensions aloud and hold the calipers in view. Only audio and sampled frames go to the PC|Upp till 5 min · 2 GB. Läs upp måtten och håll skjutmåttet i bild. Bara ljud och utvalda bilder skickas till datorn
over local HTTP|via lokal HTTP
via direct WebRTC|direkt via WebRTC
Play the clip to check the sound, then send it to your PC.|Spela upp klippet för att kontrollera ljudet och skicka det sedan till datorn.
Send video references to PC|Skicka videounderlag till datorn
Send frames only · no audio|Skicka bara bilder · utan ljud
Allow camera and microphone access|Tillåt kamera och mikrofon
Allow camera and microphone access.|Tillåt kamera och mikrofon.
Open Settings → Apps → Chrome. Turn on Camera and Microphone, then come back here. If both are on, check permissions for this site in Chrome.|Öppna Inställningar → Appar → Chrome. Slå på Kamera och Mikrofon och gå sedan tillbaka hit. Om båda är på, kontrollera webbplatsens behörigheter i Chrome.
Allow camera and microphone access for your browser in device settings and for this site in your browser.|Tillåt kamera och mikrofon för webbläsaren i enhetens inställningar och för den här sidan i webbläsaren.
Try again|Försök igen
Start recording|Starta inspelning
Stop recording|Stoppa inspelning
Cancel|Avbryt
Discard|Kasta
Preparing…|Förbereder…
Say a few words to check the microphone.|Säg några ord för att testa mikrofonen.
Speak to test your microphone. Start recording becomes available when the meter moves.|Prata för att testa mikrofonen. När mätaren rör sig kan du starta inspelningen.
Mic signal detected · Up to 5 minutes|Mikrofonen fungerar · Upp till 5 minuter
No recent mic signal. Check the meter.|Ingen mikrofonsignal. Kontrollera mätaren.
Recording · Keep Capture open|Spelar in · Håll Capture öppet
Tap Play to start the camera preview.|Tryck på Spela för att visa kamerabilden.
Check the exact microphone track that will go to your PC.|Kontrollera ljudspåret som skickas till datorn.
Play the audio below to check your measurements, then tap Send.|Lyssna på ljudet nedan för att kontrollera måtten och tryck sedan på Skicka.
No microphone signal recorded. Discard and try again.|Ingen mikrofonsignal spelades in. Kasta inspelningen och försök igen.
Reading the audio track…|Läser ljudspåret…
Checking alternate audio tracks…|Kontrollerar andra ljudspår…
Capture could not read this clip’s audio. Try another export or send frames only and enter the measurements on the PC.|Capture kunde inte läsa ljudet. Prova en annan export eller skicka bara bilder och ange måtten på datorn.
Sending audio and frames…|Skickar ljud och bilder…
Sending frames only…|Skickar bara bilder…
Frames saved without audio. Enter notes in References.|Bilder sparade utan ljud. Lägg till anteckningar i Underlag.
Saved in References. On your PC, select Review video, check the transcript and add it to your project.|Sparat i Underlag. Välj Granska video på datorn, kontrollera transkriberingen och lägg till den i projektet.`.split("\n").map(row=>row.split("|")));
Object.assign(sv,{
 "Parts":"Delar","Sign in with ChatGPT first":"Logga in med ChatGPT först",
 "READY TO EDIT":"REDO ATT REDIGERA",
 "Describe the change below. For a precise location, click Mark point and then a surface.":"Beskriv ändringen nedan. Klicka på Markera punkt och sedan på en yta för att ange en exakt plats.",
 "Try offline raises the sample tray to 50 mm without contacting Codex.":"Testa offline höjer exempellådan till 50 mm utan att kontakta Codex.",
 "Local HTTP is unencrypted. Only use trusted Wi-Fi.":"Lokal HTTP är okrypterad. Använd bara betrodda wifi-nät.",
 "Include in the next request":"Ta med i nästa fråga","Edit photo":"Redigera foto",
 "Select up to six photos":"Välj högst sex foton","Trim to 2 GB or less first.":"Korta först ned klippet till högst 2 GB.",
 "Shift + drag for 10× finer steps":"Skift + dra för 10 gånger finare steg",
 "Camera recording failed.":"Kunde inte spela in video.",
 "Shorten the instructions first.":"Korta ned instruktionerna först.",
 "Enter a transcript first.":"Ange en transkribering först.","Add a transcript first.":"Lägg till en transkribering först."
});
Object.assign(sv,{
 "Inspect capture": "Undersök inspelning",
 "1 · Review selected views": "1 · Granska valda vyer",
 "2 · Review findings": "2 · Granska fynd",
 "Selected video frame": "Vald videobild",
 "Recommended": "Rekommenderade",
 "All views": "Alla bilder",
 "Reset selection": "Återställ urval",
 "Restore recommended views": "Återställ rekommenderade vyer",
 "Recommended view": "Rekommenderad vy",
 "Selected for sharpness and visual variation. Click any frame to include or exclude it. Rotate to show missing sides in a follow-up capture if needed.": "Bilder valda efter skärpa och visuell variation. Klicka på en bild för att ta med eller välja bort den. Visa saknade sidor i en ny inspelning vid behov.",
 "Transcript / notes (optional)": "Transkribering / anteckningar (valfritt)",
 "Add context or correct spoken measurements": "Lägg till sammanhang eller rätta upplästa mått",
 "Inspect object with Codex →": "Undersök objekt med Codex →",
 "Selected views and optional transcript are sent to Codex. Audio stays on this PC. No dimensions are calculated from images.": "Valda bilder och eventuell transkribering skickas till Codex. Ljudet stannar på datorn. Inga mått beräknas från bilder.",
 "What is visible? What is uncertain? What else should be captured or measured?": "Vad syns? Vad är osäkert? Vad behöver visas eller mätas?",
 "Ready to inspect": "Redo att undersöka",
 "Select a view or add notes.": "Välj en bild eller lägg till anteckningar.",
 "Inspecting selected views with Codex…": "Undersöker valda bilder med Codex…",
 "You can select views while speech is processed, or skip transcription to inspect the object now.": "Du kan välja bilder medan ljudet bearbetas, eller hoppa över transkriberingen och undersöka objektet direkt.",
 "Editing is paused while Codex studies the selected views and optional notes.": "Redigering är pausad medan Codex granskar valda bilder och eventuella anteckningar.",
 "Skip transcription": "Hoppa över transkribering",
 "Transcription skipped · Ready for visual inspection.": "Transkribering överhoppad · Redo för visuell undersökning.",
 "No speech found. Inspect the selected views without narration.": "Inget tal hittades. Undersök valda bilder utan berättarröst.",
 "No narration · Ready for visual inspection.": "Ingen berättarröst · Redo för visuell undersökning.",
 "Up to 5 min · 2 GB. Rotate the object slowly, show its underside and details, and hold each view steady. Narration is optional. Only audio and chosen frames go to the PC": "Max 5 min · 2 GB. Rotera objektet långsamt, visa undersidan och detaljerna och håll varje vy stilla. Tal är valfritt. Bara ljud och utvalda bilder skickas till datorn",
 "Check the clip, then send it with or without audio.": "Granska klippet och skicka det med eller utan ljud.",
 "Capture could not read this clip’s audio. Send frames only to inspect the object without narration.": "Capture kunde inte läsa ljudet. Skicka bara bilder för att undersöka objektet utan tal.",
 "Choosing sharp, complementary views…": "Väljer skarpa, kompletterande vyer…",
 "Frames saved. Open the video on your PC to inspect the object.": "Bilder sparade. Öppna videon på datorn för att undersöka objektet.",
 "Saved in References. Open the video on your PC to review the selected views and optional transcript.": "Sparat i Underlag. Öppna videon på datorn för att granska de valda bilderna och eventuell transkribering.",
 "Record with mic": "Spela in med mikrofon",
 "Record views only": "Filma objekt utan tal",
 "No microphone signal recorded. You can still send the visual references.": "Inget mikrofonljud spelades in. Du kan ändå skicka bilderna."
});
Object.assign(sv,{
 "Previous frame":"Föregående bild","Next frame":"Nästa bild",
 "Describe this mark":"Beskriv markeringen",
 "Describe this point":"Beskriv punkten",
 "Video review":"Videogranskning",
 "1 · Keyframes":"1 · Nyckelbilder",
 "2 · Transcript":"2 · Transkribering",
 "3 · Inspect":"3 · Granska",
 "4 · Findings":"4 · Resultat",
 "Choose keyframes":"Välj nyckelbilder",
 "Review findings":"Kontrollera resultatet",
 "Hover to preview. Click to toggle a checkmark. All views shows the other frames sent by your phone.":"Håll musen över en bild för att förhandsvisa den. Klicka för att välja eller välja bort. Alla vyer visar även övriga bilder från mobilen.",
 "Frames saved. Return to your PC and choose Review video to select keyframes.":"Bilder sparade. Välj Granska video på datorn för att välja nyckelbilder.",
 "Saved. Choose Review video on your PC. Transcription starts automatically.":"Sparat. Välj Granska video på datorn. Transkriberingen startar automatiskt."
});
Object.assign(sv,{"Changed from default":"Ändrat från standardvärdet","◆ Changed from default":"◆ Ändrat från standardvärdet","/// Overhangs > 45°":"/// Överhäng > 45°"});
Object.assign(sv,{"Go to next action ↓":"Till nästa åtgärd ↓","Needs review":"Behöver granskas","✓ Added to notes":"✓ Tillagd i anteckningar"});
function translate(s){
 if(lang!=="sv")return s;
 if(s.includes("Solid volume ≈ "))return s
 .replace("Assembly bounds · select one part for individual fit","Hela modellen · välj en del för att kontrollera passformen")
 .replace("Exceeds 250 mm","Överskrider 250 mm").replace("Within 250 mm per axis","Inom 250 mm per axel")
 .replace("Solid volume","Volym").replace("Surface","Yta").replace("Overhangs","Överhäng")
 .replace("of area","av ytan").replace("Current preview · assumes a closed mesh","Aktuell förhandsvisning · förutsätter en sluten modell");
 const key=s.trim().replace(/\s+/g," ");
 const result=Object.hasOwn(sv,key)?sv[key]:key
 .replace(/^External file operation blocked · (\w+)\. Request a self-contained model\.$/,"Extern filåtgärd blockerad · $1. Be om en fristående modell.")
 .replace(/^Rendering /,"Renderar ").replace(/^Previewing /,"Förhandsvisar ").replace(/^Loading mesh /,"Läser modell ")
 .replace(/^Downloading /,"Hämtar ").replace(/^Update & Restart /,"Uppdatera och starta om ").replace(/^Update v/,"Uppdatera till v")
 .replace(/ · Brief$/," · Beskrivning").replace(/ · References$/," · Underlag").replace(/ · Cached · /," · Cachelagrad · ")
 .replace(/^Analyze sends your brief, notes and (\d+) selected photos? to Codex\..*$/,"Beskrivning, anteckningar och valda foton ($1) skickas till Codex. Du får granska frågorna innan modellen skapas.")
 .replace(/^(\d+) of (\d+) still to answer$/,"$1 av $2 frågor kvar")
 .replace(/^(\d+) of (\d+) photos included\. Check up to 6\. Click an image to edit\./,"$1 av $2 foton valda. Välj högst 6. Klicka på en bild för att redigera.")
 .replace(/Open Review video and add the instructions to Notes\. Videos are not included automatically\.$/,sv["Open Review video and add the instructions to Notes. Videos are not included automatically."])
 .replace(/^References · /,"Underlag · ").replace(/^Export (\d+) STL files$/,"Exportera $1 STL-filer")
 .replace(/^Photo (\d+)$/,"Foto $1").replace(/^Send to PC \(/,"Skicka till datorn (")
 .replace(/^Examining video frames /,"Granskar videobilder ").replace(/ views selected$/," vyer valda").replace(/^Sampling frame /,"Hämtar bild ").replace(/ frames selected$/," bilder valda")
 .replace(/^YOU \//,"DU /").replace(/\.scad · Ready/,".scad · Klar").replace(/\.scad · Draft/,".scad · Utkast")
 .replace(/^(V\d+) saved locally$/,"$1 sparad lokalt").replace(/^(V\d+) ready · Select to preview$/,"$1 klar · Välj för att förhandsvisa");
 return key===result?s:s.replace(s.trim(),()=>result);
}
const desktop=!!document.getElementById("steps"),embedded=!desktop&&window.parent!==window;
const system=(window.windowsLanguage||navigator.language||"en").split("-")[0]==="sv"?"sv":"en";
let lang=system,mode="system",save,changed=false;
const menu=document.createElement("select");
menu.id="uiLanguage";menu.title="Language";menu.setAttribute("aria-label","Language");
menu.style.cssText="font-size:13px;width:auto;max-width:128px;padding:5px;color:#f6ebda;background:#242425;border:1px solid #494949;border-radius:6px";
menu.add(new Option("System default","system"));menu.add(new Option("Svenska","sv"));menu.add(new Option("English","en"));
if(!embedded)document.querySelector(desktop?"#steps":"header").append(menu);
const originals=new WeakMap();
function localize(node){
 const el=node.nodeType===3?node.parentElement:node;
 if(el?.id==="briefProject"&&el.dataset.saved==="true")return;
 if(!el||!el.closest||el.closest("script,style,svg,[data-verbatim],#params,#variant,#parts label,#projectName,#description,#notes,#messages .human,#questions legend,#photos img,#changes"))return;
 if(node.nodeType===3){
   if(el.matches("textarea,input")||!node.data.trim())return;
   const source=originals.get(node)??node.data;
   const next=translate(source);
   if(next!==node.data){originals.set(node,source);node.data=next;}
   return;
 }
 if(el.matches("option:not([value])"))el.value=el.textContent;
 for(const attr of ["title","aria-label","placeholder"]){
   if(!el.hasAttribute(attr)||el.closest("#questions")&&attr==="aria-label")continue;
   const old=el.getAttribute(attr),cache=originals.get(el)||{};
   const source=cache[attr]?.last===old?cache[attr].source:old,next=translate(source);
   if(next!==old){cache[attr]={source,last:next};originals.set(el,cache);el.setAttribute(attr,next);}
 }
 for(const child of el.childNodes)localize(child);
}
function apply(value){
 mode=["sv","en"].includes(value)?value:"system";
 menu.value=mode;lang=mode==="system"?system:mode;
 document.documentElement.lang=lang;
 localize(document.body);
 const speech=document.getElementById("language");
 if(speech){
   const names=new Intl.DisplayNames([lang],{type:"language"});
   for(const o of speech.options)if(o.value!=="auto")o.textContent=names.of(o.value);
 }
}
let previous="",last="",asked=false;
function reset(){previous=last="";asked=false;}
async function choose(value){
 changed=true;reset();asked=true;apply(value);
 try{
   if(desktop)await save(mode);
   else localStorage.setItem("cadaver.locale",mode);
 }catch{alert(lang==="sv"?"Språkvalet kunde inte sparas.":"Could not save your language preference.");}
}
menu.onchange=()=>choose(menu.value);
function detect(input){
 const words=new Set(input.toLowerCase().match(/\p{L}+/gu)||[]);
 const count=s=>s.split(" ").filter(w=>words.has(w)).length;
 const a=count("jag vi den det här där en ett och med vill ska kan göra gör behöver på av för som är vara till mer inte längre större mindre bredare högre hålet lådan ändra från mått så att ha flytta delen min mellan två");
 const b=count("we this that it the a an and with want should can make need on of for is are to more not longer larger smaller wider higher hole box change from so have move part my between two please would like");
 return a>=3&&!b?"sv":b>=3&&!a?"en":"";
}
function sample(input){
 if(embedded)return parent.Locale.sample(input);
 if(asked||!input?.trim())return;
 const value=input.trim().toLowerCase();
 if(value===last)return;
 const edit=last&&(value.startsWith(last)||last.startsWith(value));
 last=value;
 const candidate=detect(value);
 if(!candidate||candidate===lang){previous="";return;}
 if(edit||previous!==candidate){previous=candidate;return;}
 asked=true;
 const dialog=document.createElement("dialog");
 dialog.dataset.verbatim="";dialog.lang=candidate;
 dialog.style.cssText="max-width:min(360px,85vw);padding:20px;background:#232324;color:#fff0dc;border:1px solid #555;border-radius:12px";
 const question=document.createElement("p");
 question.textContent=candidate==="sv"?"Du verkar använda svenska. Vill du byta till svenska i CADAVER Labs?":"You seem to be using English. Switch CADAVER Labs to English?";
 dialog.append(question);
 for(const yes of [true,false]){
   const b=document.createElement("button");
   b.textContent=candidate==="sv"?(yes?"Byt till svenska":"Nej tack"):(yes?"Switch to English":"No thanks");
   b.style.cssText="padding:10px;margin:4px;color:white;border:0;border-radius:6px;background:"+(yes?"#ba3329":"#454546");
   b.onclick=()=>{dialog.close();if(yes)choose(candidate);};dialog.append(b);
 }
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
}
document.addEventListener("change",e=>{
 if(e.target.matches("#briefInput,#refNotes,#promptText,#speechText,#note,#questions input"))sample(e.target.value);
});
let initial="system";
if(!desktop){
 try{initial=embedded?parent.Locale.language:localStorage.getItem("cadaver.locale");}catch{}
 const hash=location.hash;
 if(/:(sv|en)$/.test(hash)){initial=hash.slice(-2);history.replaceState(null,"",hash.slice(0,-3));}
}
apply(initial);
new MutationObserver(records=>{
 for(const r of records)if(r.type==="attributes")localize(r.target);else for(const n of r.addedNodes)localize(n);
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["placeholder","title","aria-label"]});
return {get language(){return lang;},get suffix(){return mode==="system"?"":":"+mode;},translate,sample,reset,detect,
 init(value,writer){save=writer;if(!changed)apply(value);}};
})();
