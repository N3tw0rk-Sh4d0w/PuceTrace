# PuceTrace

PuceTrace est un laboratoire web pédagogique pour observer le chemin entre le programme, les registres et les broches d’un microcontrôleur. Il fonctionne localement dans un navigateur, avec un serveur Python pour compiler le C AVR.

## Démarrer

Prérequis

- Python 3.9 ou supérieur et un navigateur récent
- Pour compiler du C AVR, `avr-gcc`, `avr-libc` et `binutils-avr`. Les commandes `avr-gcc`, `avr-objcopy`, `avr-objdump` et `avr-size` doivent être accessibles dans le PATH.

Depuis ce dossier, lancer

```sh
python3 server.py
```

Ouvrir [http://127.0.0.1:8765](http://127.0.0.1:8765). Sur Windows, la commande peut être `python server.py`. La variable `PORT` permet de choisir un autre port. Arrêter le serveur avec Ctrl+C.

## Explorer l’application

### Parcours débutant

Six leçons guident l’observation des bits de DDRB, PORTB et PINB sur l’ATmega328P. Sélectionner une colonne pour suivre une broche, puis utiliser le bouton de l’expérience. Le schéma, les explications et l’extrait C évoluent ensemble. Le parcours propose aussi une exploration libre et mémorise les leçons terminées dans le navigateur.

### Atelier AVR

Le bouton **Mode complet** ouvre l’éditeur C et les vues du processeur, des mémoires et des ports.

1. Choisir un exemple ou écrire du C avec avr-libc, puis compiler.
2. Utiliser **Étape suivante** pour suivre la lecture Flash, le décodage, l’exécution et le circuit. La lecture automatique et sa vitesse sont réglables.
3. Utiliser **Sauter à une E/S** pour rechercher un accès GPIO. La recherche est limitée à 50 000 instructions et peut être annulée.
4. Sélectionner un port et une colonne dans la carte des registres. Le **Banc libre** permet de modifier une copie de l’état sans changer le programme exécuté.
5. Consulter **Mémoire Flash** pour voir les octets compilés et exporter le fichier HEX pour un programmateur compatible.

La compilation produit un binaire pour l’ATmega328P. Les instructions décodées par avr-objdump sont interprétées dans le navigateur. Le modèle prend en charge un sous-ensemble d’instructions AVR, les registres du CPU, la pile, la SRAM, les ports B/C/D et une partie de Timer0, dont le PWM rapide non inversé sur OC0A.

### Autres architectures

Le lien **Architectures** ouvre un laboratoire logique pour le STM32F103C8 et l’ESP32 classique. Choisir une broche et une expérience, avancer étape par étape, ou modifier la suite d’opérations.

- **STM32F103C8** · activation de l’horloge RCC, configuration CRL de PA0 à PA7, ODR, IDR et commandes BSRR.
- **ESP32 classique** · routage GPIO simplifié, autorisation de sortie, registres de sortie et d’entrée, commandes de mise à 1 ou 0. GPIO34 et GPIO35 sont des entrées seules sans rappel interne.

Les opérations de ce laboratoire sont pédagogiques. Le code C affiché est indicatif et n’est pas compilé. **La compilation et l’émulation d’instructions restent réservées à l’ATmega328P.**

Le bouton **Puces** ouvre aussi un comparateur GPIO pour l’ATmega328P, l’ATmega2560, le STM32F103C8 et l’ESP32 classique. Le bouton **Identité** permet de choisir et télécharger les variantes de l’icône PT. Le thème clair ou sombre est mémorisé dans le navigateur.

## Limites du modèle

- PuceTrace n’est pas un émulateur matériel complet. Le modèle AVR s’arrête sur les instructions ou accès non pris en charge. Une compilation réussie ne garantit pas que tout le programme soit simulable.
- Les interruptions, UART, ADC, SPI, I²C, EEPROM, bootloader et fusibles ne sont pas simulés. Timer0 et le PWM sont partiels. La vue PWM suppose 16 MHz.
- Le laboratoire STM32/ESP32 ne simule pas les instructions ARM ou Xtensa, les caches, les interruptions ni les délais matériels.
- Les schémas et animations sont des représentations logiques. Une entrée flottante vaut 0 par convention. Les tensions et charges électriques ne sont pas simulées.
- Les fichiers Arduino .ino et le cœur Arduino ne sont pas intégrés. L’export HEX ne téléverse pas directement le programme sur une carte.

## Vérifications

Depuis le dossier du projet

```sh
python3 -m unittest discover -s tests -v
node --test tests/test_arch_model.cjs
```

Les tests Python vérifient les fichiers et la compilation des exemples AVR. Les tests de compilation sont ignorés si les outils AVR manquent. Les tests du modèle d’architecture nécessitent Node.js 18 ou supérieur.

## Organisation

- `index.html`, `app.js`, `machine.js` · atelier et modèle AVR
- `beginner.js`, `circuit-shared.js`, `maps.js`, `extras.js` · parcours, schémas, cartes et comparateur
- `architectures.html`, `architectures.js`, `arch-model.js` · laboratoire STM32 et ESP32
- `style.css`, `beginner.css`, `polish.css`, `architectures.css` · présentation
- `server.py` · serveur local et compilation AVR
- `tests/` · vérifications automatisées
- `docs/deploiement.md` · plan du futur déploiement

## Déploiement

Le serveur actuel est prévu pour un usage local. La page d’accueil, les comptes, l’espace personnel et le déploiement public sont envisagés dans le [plan de déploiement](docs/deploiement.md). Ils ne sont pas encore intégrés.

## Références techniques

- [Microchip, ATmega328P](https://www.microchip.com/en-us/product/ATmega328P)
- [Microchip, ATmega2560](https://www.microchip.com/en-us/product/ATmega2560)
- [Microchip, manuel des instructions AVR](https://www.microchip.com/content/dam/mchp/documents/MCU08/ProductDocuments/ReferenceManuals/AVR-InstructionSet-Manual-DS40002198.pdf)
- [ST, manuel RM0008](https://www.st.com/resource/en/reference_manual/rm0008-.pdf)
- [Espressif, GPIO ESP32](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html)
- [Espressif, mémoires ESP32](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/memory-types.html)
