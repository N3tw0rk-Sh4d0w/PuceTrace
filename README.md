# PuceTrace — laboratoire des bits

Atelier web local pour compiler du C AVR, suivre les instructions machine et comprendre le circuit logique des broches de l’ATmega328P.

## Démarrage

Prérequis

- Python 3.9 ou supérieur
- avr-gcc, avr-libc et binutils-avr, avec `avr-gcc`, `avr-objcopy`, `avr-objdump` et `avr-size` accessibles dans le PATH
- Un navigateur récent

Dans le dossier de l’application, lancez

```sh
python3 server.py
```

Ouvrez ensuite http://127.0.0.1:8765. La page doit être ouverte depuis ce serveur pour compiler. Sur Windows, la commande peut être `python server.py`. La variable d’environnement PORT permet de choisir un autre port.

## Parcours débutant

La page s’ouvre sur six leçons guidées. Chaque leçon propose une action, une représentation du bit et de la broche, le résultat immédiat et un extrait C expliqué. La colonne colorée associe les bits DDRB, PORTB et PINB à la même broche. Le parcours inclut une exploration libre et mémorise les leçons terminées sur ce navigateur.

Le bouton **Mode complet** donne accès à l’éditeur, à la compilation AVR et aux cartes détaillées de la version précédente. Les expériences guidées utilisent leur propre petit modèle logique et ne modifient pas le programme compilé.

## Première expérience

1. L’exemple « Bits et LED sur PB5 » est compilé au démarrage.
2. Cliquez sur **Étape suivante** pour parcourir lecture Flash, décodage, exécution et circuit. **Sauter à une E/S** avance jusqu’au prochain accès GPIO, dans la limite de 50 000 instructions.
3. Observez les octets binaires sur le bus, puis les lignes DDR, PORT et PIN. Sélectionnez un bit pour voir son circuit. Décochez **Suivre E/S** pour garder la même broche sélectionnée.
4. Avec l’exemple bouton, sélectionnez PB0 et imposez un niveau externe. Le programme lit PINB à chaque tour.
5. Consultez **Mémoire Flash** pour les octets compilés. Modifiez le C, choisissez une optimisation et compilez de nouveau. **HEX** exporte le programme compilé pour un programmateur compatible.

## Ce qui est exécuté

Le compilateur est réel. Il accepte un fichier C AVR complet, ses fonctions et les bibliothèques disponibles dans l’installation. Le fichier HEX exporté correspond au binaire compilé pour l’ATmega328P. La Flash affichée contient les octets de ce binaire, dans l’ordre des adresses. Les instructions sont décodées par avr-objdump puis interprétées dans le navigateur.

Le modèle exécute un sous-ensemble d’instructions AVR, avec registres de travail, PC, SREG, pile, SRAM, GPIO B/C/D et une partie du Timer0. Il s’arrête explicitement sur une instruction ou un accès périphérique non modélisé. Les modes Timer0 normal, CTC et PWM rapide non inversé sur OC0A sont partiellement représentés. La vue PWM suppose une horloge de 16 MHz. Les octets de données et les états affichés proviennent du modèle ; le dessin des circuits et le déplacement visuel sont pédagogiques.

## Limites importantes

- Ce n’est pas un émulateur matériel complet. Les interruptions, UART, ADC, SPI, I²C, EEPROM, bootloader, fusibles et nombreux périphériques ne sont pas simulés.
- Les durées sont approximatives. Le pipeline, les délais électriques, les détails de synchronisation et de double tampon du PWM ne sont pas reproduits.
- Les entrées flottantes sont lues à 0 par convention. Le modèle ne simule ni tension analogique ni charge. PB6/PB7 et PC6 ont des fonctions matérielles particulières selon la configuration.
- Le code C est compilé même si certaines instructions ou certains périphériques ne sont pas pris en charge par le modèle. Une compilation réussie ne garantit pas que tout le programme puisse être simulé.
- Les fichiers Arduino .ino et le cœur Arduino ne sont pas intégrés. Utilisez du C avec avr-libc. Le téléchargement HEX ne programme pas directement une carte physique.
- Les tailles affichées sont celles rapportées par les outils de compilation. La SRAM statique exclut la pile et les allocations dynamiques.

## Références

- [Fiche technique ATmega328P, Microchip](https://www.microchip.com/en-us/product/ATmega328P)
- [Manuel des instructions AVR, Microchip](https://www.microchip.com/content/dam/mchp/documents/MCU08/ProductDocuments/ReferenceManuals/AVR-InstructionSet-Manual-DS40002198.pdf)

## Carte interactive

La vue **Registres ↔ broches** présente huit colonnes par port. Dans la colonne 5, DDRB[5], PORTB[5] et PINB[5] correspondent à PB5. Chaque bit possède sa propre commande de broche. Une écriture de l’octet peut donc changer plusieurs broches simultanément.

Cliquez sur **Banc libre** pour isoler une copie de l’état courant. Basculez des bits, saisissez un octet complet en binaire, hexadécimal ou décimal, ou essayez les quatre combinaisons DDR/PORT. Le bouton d’écriture dans PIN bascule le verrou PORT sélectionné. Le retour à l’exécution abandonne les modifications du banc.

La vue **Architecture** montre les bus du programme et des données. Sélectionnez un bloc puis **Prochain échange du bloc** pour avancer jusqu’à un accès correspondant. Pour observer la copie au démarrage, choisissez l’expérience **Flash → SRAM au démarrage**, sélectionnez Flash ou SRAM et avancez aux échanges. La copie passe par le CPU.

Après avoir remplacé une ancienne version, arrêtez son serveur avec Ctrl+C, lancez `python3 server.py` dans le nouveau dossier et rechargez la page.

## Présentation et comparateur

Le bouton **Mode sombre / Mode clair** règle le thème et mémorise la préférence. Les deux modes partagent le schéma logique de la broche. Les fenêtres Guide et Flash disposent de contrastes adaptés au thème.

**Puces** ouvre un comparateur GPIO pédagogique pour ATmega328P, ATmega2560, STM32F103C8 et ESP32 classique. Les registres et les modes présentés dépendent de la famille. La compilation et l’exécution du mode complet restent réservées à l’ATmega328P. Les autres cibles sont des modèles de comparaison de GPIO, avec routage simplifié.

**Identité** permet de choisir entre deux icônes SVG et de télécharger les tracés. Le monogramme PT reprend les pistes du P et ajoute un T. La version lumineuse concentre un halo bleu sur le contact. Une version plate et une version monochrome sont également fournies. Les PNG du monogramme sont fournis en 16, 32, 64, 128, 256 et 512 pixels. Une recherche de marques et une vérification des ressemblances graphiques restent nécessaires avant une diffusion publique.

Références du comparateur
- [Microchip ATmega2560](https://www.microchip.com/en-us/product/atmega2560)
- [ST RM0008](https://www.st.com/resource/en/reference_manual/rm0008-.pdf)
- [Espressif GPIO ESP32](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html)

Pour modifier l’icône, ouvrir `icon.svg` dans [Inkscape](https://inkscape.org/) ou [Penpot](https://penpot.app/). Les tracés sont éditables. Les tutoriels d’[Inkscape](https://inkscape.org/learn/tutorials/) présentent les formes et les chemins.


## Lecture guidée et animations

Le parcours débutant propose six expériences. Choisissez une colonne pour suivre une broche dans DDR, PORT et PIN, puis utilisez le bouton de l’expérience. Le schéma montre le chemin de commande en vert et le retour de lecture en violet. Les chiffres indiquent les niveaux logiques. Le glossaire sous le schéma explique les termes. Sur petit écran, le schéma se présente sous forme de cartes reliées.

Les signaux s’animent pendant la lecture ou brièvement après une action. La pause immobilise les animations. Les préférences système de réduction des animations sont respectées. Dans le mode complet, la recherche d’un accès se fait par étapes et peut être annulée. Après modification du code, recompilez avant de reprendre l’exécution.

Le schéma est un modèle logique simplifié. Une entrée déconnectée vaut 0 par convention dans la simulation, alors que sa tension réelle peut être indéterminée. Les autres familles du comparateur restent des démonstrations GPIO. Seul l’ATmega328P dispose du compilateur et du modèle d’exécution du mode complet.


## Vérifications locales

Les vérifications des fichiers et de la compilation des cinq exemples se lancent depuis le dossier de l’application avec

```sh
python3 -m unittest discover -s tests -v
```

Les tests de compilation sont ignorés si les outils AVR ne sont pas installés.
