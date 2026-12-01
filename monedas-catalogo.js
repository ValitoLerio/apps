/* Catálogo de las monedas conmemorativas de 2 € de los países del euro.
   Una línea por moneda: año|país|tema. Las comunes a todos los países
   (Tratado de Roma 2007, UEM 2009, 10 años del euro 2012, bandera 2015 y
   Erasmus 2022) se ponen aparte, con los países que las sacaron.
   Fuentes: páginas del BCE (2008, 2017, 2022-2025), lista de España del
   Banco de España y base de datos two-euro-coins-data (resto). 2026 está
   incompleto: se irá completando. */
window.CATALOGO_2E = (function(){
var COMUNES = [
  ["2007", "50 años del Tratado de Roma", "Austria,Bélgica,Alemania,España,Finlandia,Francia,Grecia,Irlanda,Italia,Luxemburgo,Países Bajos,Portugal,Eslovenia"],
  ["2009", "10 años de la Unión Económica y Monetaria", "Austria,Bélgica,Alemania,España,Finlandia,Francia,Grecia,Irlanda,Italia,Luxemburgo,Países Bajos,Portugal,Eslovenia,Chipre,Malta,Eslovaquia"],
  ["2012", "10 años del euro", "Austria,Bélgica,Alemania,España,Finlandia,Francia,Grecia,Irlanda,Italia,Luxemburgo,Países Bajos,Portugal,Eslovenia,Chipre,Malta,Eslovaquia,Estonia"],
  ["2015", "30 años de la bandera europea", "Austria,Bélgica,Alemania,España,Finlandia,Francia,Grecia,Irlanda,Italia,Luxemburgo,Países Bajos,Portugal,Eslovenia,Chipre,Malta,Eslovaquia,Estonia,Letonia,Lituania"],
  ["2022", "35 años del programa Erasmus", "Austria,Bélgica,Alemania,España,Finlandia,Francia,Grecia,Irlanda,Italia,Luxemburgo,Países Bajos,Portugal,Eslovenia,Chipre,Malta,Eslovaquia,Estonia,Letonia,Lituania"]
];
var L = `
2004|Finlandia|Ampliación de la UE a 25 países
2004|Grecia|Juegos Olímpicos de Atenas 2004
2004|Italia|50 años del Programa Mundial de Alimentos
2004|Luxemburgo|Gran Duque Enrique y su monograma
2004|San Marino|Bartolomeo Borghesi
2004|Vaticano|75 años del Estado de la Ciudad del Vaticano
2005|Austria|50 años del Tratado de Estado
2005|Bélgica|Unión Económica Belgo-Luxemburguesa
2005|Finlandia|60 años de la ONU
2005|Italia|1 año de la Constitución Europea
2005|Luxemburgo|Grandes Duques Enrique y Adolfo
2005|San Marino|Año Mundial de la Física
2005|Vaticano|Jornada Mundial de la Juventud de Colonia
2006|Alemania|Schleswig-Holstein
2006|Bélgica|Atomium
2006|Finlandia|100 años del sufragio universal
2006|Italia|Juegos Olímpicos de Invierno de Turín
2006|Luxemburgo|25 años del Gran Duque heredero Guillermo
2006|San Marino|500 años de la muerte de Cristóbal Colón
2006|Vaticano|500 años de la Guardia Suiza
2007|Alemania|Mecklemburgo-Pomerania Occidental
2007|Finlandia|90 años de la independencia
2007|Luxemburgo|Palacio Gran Ducal
2007|Mónaco|25 años de la muerte de Grace Kelly
2007|Portugal|Presidencia portuguesa de la UE
2007|San Marino|200 años de Giuseppe Garibaldi
2007|Vaticano|80 años del papa Benedicto XVI
2008|Vaticano|Año de San Pablo
2008|Finlandia|60 años de la Declaración de Derechos Humanos
2008|Portugal|60 años de la Declaración de Derechos Humanos
2008|Francia|Presidencia francesa de la UE
2008|Eslovenia|500 años de Primož Trubar
2008|Bélgica|60 años de la Declaración de Derechos Humanos
2008|San Marino|Año Europeo del Diálogo Intercultural
2008|Italia|60 años de la Declaración de Derechos Humanos
2008|Luxemburgo|Gran Duque Enrique y castillo de Berg
2008|Alemania|Hamburgo
2009|Alemania|Sarre
2009|Bélgica|200 años de Louis Braille
2009|Finlandia|200 años de la autonomía (Dieta de Porvoo)
2009|Italia|200 años de Louis Braille
2009|Luxemburgo|Gran Duque Enrique y Gran Duquesa Carlota
2009|Portugal|Juegos de la Lusofonía
2009|San Marino|Año Europeo de la Creatividad
2009|Eslovaquia|20 años del 17 de noviembre de 1989
2009|Vaticano|Año Internacional de la Astronomía
2010|Alemania|Bremen
2010|Bélgica|Presidencia belga de la UE
2010|Finlandia|150 años de la moneda finlandesa
2010|Francia|70 años del Llamamiento del 18 de junio
2010|Grecia|2500 años de la batalla de Maratón
2010|Italia|200 años de Cavour
2010|Luxemburgo|Escudo del Gran Duque
2010|Portugal|100 años de la República
2010|San Marino|500 años de la muerte de Botticelli
2010|Eslovenia|200 años del Jardín Botánico de Liubliana
2010|Vaticano|Año Sacerdotal
2011|Alemania|Renania del Norte-Westfalia
2011|Bélgica|100 años del Día de la Mujer
2011|Finlandia|200 años del Banco de Finlandia
2011|Francia|30 años de la Fiesta de la Música
2011|Grecia|Juegos Mundiales Special Olympics Atenas
2011|Italia|150 años de la unificación de Italia
2011|Luxemburgo|50 años del Gran Duque Juan como lugarteniente
2011|Malta|Primeras elecciones de 1849
2011|Mónaco|Boda de Alberto II y Charlene
2011|Países Bajos|500 años del Elogio de la locura (Erasmo)
2011|Portugal|500 años de Fernão Mendes Pinto
2011|San Marino|500 años de Giorgio Vasari
2011|Eslovaquia|20 años del Grupo de Visegrado
2011|Eslovenia|100 años de Franc Rozman-Stane
2011|Vaticano|Jornada Mundial de la Juventud de Madrid
2012|Alemania|Baviera
2012|Bélgica|75 años del Concurso Reina Isabel
2012|Finlandia|150 años de Helene Schjerfbeck
2012|Francia|100 años del abate Pierre
2012|Italia|100 años de la muerte de Giovanni Pascoli
2012|Luxemburgo|Boda del Gran Duque heredero Guillermo
2012|Luxemburgo|Grandes Duques Enrique y Guillermo IV
2012|Malta|Sufragio de 1887
2012|Mónaco|500 años de la independencia (Luciano I)
2012|Portugal|Guimarães, capital europea de la cultura
2012|Vaticano|Encuentro Mundial de las Familias
2013|Alemania|Baden-Wurtemberg
2013|Alemania|50 años del Tratado del Elíseo
2013|Bélgica|100 años del Instituto Meteorológico
2013|Finlandia|125 años de F. E. Sillanpää
2013|Finlandia|150 años del Parlamento
2013|Francia|150 años de Pierre de Coubertin
2013|Francia|50 años del Tratado del Elíseo
2013|Grecia|100 años de la unión de Creta con Grecia
2013|Grecia|2400 años de la Academia de Platón
2013|Italia|700 años de Boccaccio
2013|Italia|200 años de Giuseppe Verdi
2013|Luxemburgo|Himno nacional
2013|Malta|Autogobierno de 1921
2013|Mónaco|20 años en la ONU
2013|Países Bajos|200 años del Reino
2013|Países Bajos|Doble retrato (sucesión al trono)
2013|Portugal|250 años de la Torre de los Clérigos
2013|San Marino|500 años de la muerte de Pinturicchio
2013|Eslovaquia|1150 años de Cirilo y Metodio
2013|Eslovenia|800 años de las cuevas de Postojna
2013|Vaticano|Jornada Mundial de la Juventud de Río
2013|Vaticano|Sede vacante 2013
2014|Andorra|20 años en el Consejo de Europa
2014|Alemania|Baja Sajonia
2014|Bélgica|150 años de la Cruz Roja belga
2014|Bélgica|100 años de la Primera Guerra Mundial
2014|Finlandia|100 años de Ilmari Tapiovaara
2014|Finlandia|100 años de Tove Jansson
2014|Francia|Día Mundial del Sida
2014|Francia|70 años del Desembarco de Normandía
2014|Grecia|150 años de la unión de las islas Jónicas
2014|Grecia|400 años de la muerte de El Greco
2014|Italia|200 años de los Carabinieri
2014|Italia|450 años de Galileo Galilei
2014|Letonia|Riga, capital europea de la cultura
2014|Luxemburgo|50 años del Gran Duque Juan en el trono
2014|Luxemburgo|175 años de la independencia
2014|Malta|Independencia de 1964
2014|Malta|200 años de la Policía de Malta
2014|Países Bajos|Despedida de la reina Beatriz
2014|Portugal|Año de la Agricultura Familiar
2014|Portugal|40 años de la Revolución de los Claveles
2014|San Marino|90 años de la muerte de Puccini
2014|San Marino|500 años de la muerte de Bramante
2014|Eslovaquia|10 años en la UE
2014|Eslovenia|600 años de la coronación de Bárbara de Celje
2014|Vaticano|25 años de la caída del Muro de Berlín
2015|Andorra|30 años de la mayoría de edad a los 18
2015|Andorra|25 años del Acuerdo Aduanero con la UE
2015|Alemania|25 años de la unidad alemana
2015|Alemania|Hesse
2015|Bélgica|Año Europeo del Desarrollo
2015|Finlandia|150 años de Akseli Gallen-Kallela
2015|Finlandia|150 años de Jean Sibelius
2015|Francia|225 años de la Fiesta de la Federación
2015|Francia|70 años de paz en Europa
2015|Grecia|75 años de la muerte de Spyridon Louis
2015|Italia|750 años de Dante Alighieri
2015|Italia|Expo Milán 2015
2015|Letonia|Cigüeña negra
2015|Letonia|Presidencia letona de la UE
2015|Lituania|La lengua lituana
2015|Luxemburgo|125 años de la dinastía Nassau-Weilburg
2015|Luxemburgo|15 años del Gran Duque Enrique en el trono
2015|Malta|República de Malta 1974
2015|Malta|Primer vuelo desde Malta
2015|Mónaco|800 años del primer castillo en la Roca
2015|Portugal|500 años del contacto con Timor
2015|Portugal|150 años de la Cruz Roja portuguesa
2015|San Marino|25 años de la reunificación alemana
2015|San Marino|750 años de Dante Alighieri
2015|Eslovaquia|200 años de Ľudovít Štúr
2015|Eslovenia|2000 años de Emona (Liubliana)
2015|Vaticano|Encuentro Mundial de las Familias de Filadelfia
2016|Andorra|25 años de la radio y televisión de Andorra
2016|Andorra|150 años de la Nueva Reforma de 1866
2016|Alemania|Sajonia
2016|Austria|200 años del Banco Nacional de Austria
2016|Bélgica|Día de los niños desaparecidos
2016|Bélgica|Juegos Olímpicos de Río 2016
2016|Estonia|100 años de Paul Keres
2016|Finlandia|100 años de Georg Henrik von Wright
2016|Finlandia|Eino Leino
2016|Francia|100 años de François Mitterrand
2016|Francia|Eurocopa 2016
2016|Grecia|150 años del Monasterio de Arkadi
2016|Grecia|120 años de Dimitri Mitropoulos
2016|Irlanda|100 años del Alzamiento de Pascua
2016|Italia|550 años de la muerte de Donatello
2016|Italia|2200 años de la muerte de Plauto
2016|Letonia|Vidzeme
2016|Letonia|Agricultura letona
2016|Lituania|Cultura báltica
2016|Luxemburgo|50 años del puente Gran Duquesa Carlota
2016|Malta|Fondo Malta Community Chest
2016|Malta|Templos de Ġgantija
2016|Mónaco|150 años de Montecarlo
2016|Portugal|50 años del puente 25 de Abril
2016|Portugal|Juegos Olímpicos de Río 2016
2016|San Marino|400 años de la muerte de Shakespeare
2016|San Marino|550 años de la muerte de Donatello
2016|Eslovaquia|Presidencia eslovaca de la UE
2016|Eslovenia|25 años de la independencia
2016|Vaticano|Jubileo de la Misericordia
2016|Vaticano|200 años de la Gendarmería vaticana
2017|Andorra|Andorra, el país de los Pirineos
2017|Andorra|100 años del himno de Andorra
2017|Malta|Solidaridad y paz
2017|Mónaco|Carabineros del Príncipe
2017|Portugal|150 años de Raul Brandão
2017|Letonia|Latgale
2017|Luxemburgo|200 años del Gran Duque Guillermo III
2017|Vaticano|100 años de las apariciones de Fátima
2017|Finlandia|La naturaleza finlandesa
2017|Chipre|Pafos, capital europea de la cultura
2017|Francia|25 años del lazo rosa (cáncer de mama)
2017|Bélgica|200 años de la Universidad de Gante
2017|San Marino|Año del Turismo Sostenible
2017|Letonia|Kurzeme
2017|Lituania|Vilna
2017|Estonia|Camino a la independencia
2017|Grecia|60 años de la muerte de Nikos Kazantzakis
2017|Grecia|Yacimiento de Filipos
2017|Portugal|150 años de la Policía de Seguridad Pública
2017|Vaticano|1950 años del martirio de San Pedro y San Pablo
2017|Malta|Templos de Ħaġar Qim
2017|Finlandia|100 años de la independencia
2017|Italia|2000 años de la muerte de Tito Livio
2017|Bélgica|200 años de la Universidad de Lieja
2017|San Marino|750 años de Giotto
2017|Alemania|Renania-Palatinado
2017|Eslovaquia|550 años de la Universidad Istropolitana
2017|Eslovenia|10 años del euro en Eslovenia
2017|Francia|100 años de Auguste Rodin
2017|Luxemburgo|50 años del ejército voluntario
2017|Italia|400 años de la Basílica de San Marcos
2018|Andorra|70 años de la Declaración de Derechos Humanos
2018|Andorra|25 años de la Constitución
2018|Alemania|100 años de Helmut Schmidt
2018|Alemania|Berlín
2018|Austria|100 años de la República
2018|Bélgica|50 años del satélite ESRO 2B
2018|Bélgica|50 años de Mayo del 68
2018|Estonia|100 años de los Estados bálticos (común)
2018|Estonia|100 años de la independencia
2018|Finlandia|La sauna finlandesa
2018|Finlandia|Parque nacional de Koli
2018|Francia|Simone Veil
2018|Francia|Bleuet de France (aciano)
2018|Grecia|75 años de la muerte de Kostis Palamas
2018|Grecia|70 años de la unión del Dodecaneso
2018|Italia|60 años del Ministerio de Sanidad
2018|Italia|70 años de la Constitución
2018|Letonia|Zemgale
2018|Letonia|100 años de los Estados bálticos (común)
2018|Lituania|Fiesta de la Canción y la Danza
2018|Lituania|100 años de los Estados bálticos (común)
2018|Luxemburgo|175 años de la muerte de Guillermo I
2018|Luxemburgo|150 años de la Constitución
2018|Malta|Patrimonio cultural
2018|Malta|Templos de Mnajdra
2018|Mónaco|François Joseph Bosio
2018|Portugal|250 años del Jardín Botánico de Ajuda
2018|Portugal|250 años de la Imprensa Nacional
2018|San Marino|420 años de Bernini
2018|San Marino|500 años de Tintoretto
2018|Eslovaquia|25 años de la República Eslovaca
2018|Eslovenia|Día Mundial de las Abejas
2018|Vaticano|50 años de la muerte del Padre Pío
2018|Vaticano|Año del Patrimonio Cultural (Laocoonte)
2019|Andorra|600 años del Consell de la Terra
2019|Andorra|Final de la Copa del Mundo de Esquí
2019|Alemania|30 años de la caída del Muro de Berlín
2019|Alemania|70 años del Bundesrat
2019|Bélgica|450 años de la muerte de Bruegel
2019|Bélgica|25 años del Instituto Monetario Europeo
2019|Estonia|100 años de la Universidad de Tartu
2019|Estonia|150 años de la Fiesta de la Canción
2019|Finlandia|100 años de la Constitución
2019|Francia|30 años de la caída del Muro de Berlín
2019|Francia|60 años de Astérix
2019|Grecia|150 años de la muerte de Andreas Kalvos
2019|Grecia|100 años de Manolis Andronikos
2019|Irlanda|100 años del Dáil Éireann
2019|Italia|500 años de la muerte de Leonardo da Vinci
2019|Letonia|Sol naciente (escudo)
2019|Lituania|Sutartinės (cantos lituanos)
2019|Lituania|Samogitia
2019|Luxemburgo|100 años del sufragio universal
2019|Luxemburgo|100 años de la Gran Duquesa Carlota en el trono
2019|Malta|Naturaleza y medio ambiente
2019|Malta|Templos de Ta' Ħaġrat
2019|Mónaco|200 años de Honorato V en el trono
2019|Portugal|600 años del descubrimiento de Madeira
2019|Portugal|500 años de la vuelta al mundo de Magallanes
2019|San Marino|550 años de la muerte de Filippo Lippi
2019|San Marino|500 años de la muerte de Leonardo da Vinci
2019|Eslovaquia|100 años de la muerte de Štefánik
2019|Eslovenia|100 años de la Universidad de Liubliana
2019|Vaticano|Restauración de la Capilla Sixtina
2019|Vaticano|90 años del Estado de la Ciudad del Vaticano
2020|Andorra|50 años del sufragio femenino
2020|Andorra|XXVII Cumbre Iberoamericana
2020|Alemania|50 años del arrodillamiento de Willy Brandt
2020|Alemania|Brandeburgo
2020|Bélgica|Jan van Eyck
2020|Bélgica|Año de la Sanidad Vegetal
2020|Estonia|200 años del descubrimiento de la Antártida
2020|Estonia|100 años del Tratado de Tartu
2020|Finlandia|100 años de Väinö Linna
2020|Finlandia|100 años de la Universidad de Turku
2020|Francia|Investigación médica
2020|Francia|Charles de Gaulle
2020|Grecia|100 años de la unión de Tracia
2020|Grecia|2500 años de la batalla de las Termópilas
2020|Italia|150 años de Maria Montessori
2020|Italia|80 años de los Bomberos
2020|Letonia|Cerámica de Latgale
2020|Lituania|Colina de las Cruces
2020|Lituania|Aukštaitija
2020|Luxemburgo|Nacimiento del príncipe Carlos
2020|Luxemburgo|200 años del príncipe Enrique
2020|Malta|Juegos infantiles
2020|Malta|Templos de Skorba
2020|Mónaco|300 años de Honorato III
2020|Portugal|730 años de la Universidad de Coímbra
2020|Portugal|75 años de la ONU
2020|San Marino|250 años de la muerte de Tiepolo
2020|San Marino|500 años de la muerte de Rafael
2020|Eslovaquia|20 años en la OCDE
2020|Eslovenia|500 años de Adam Bohorič
2020|Vaticano|500 años de la muerte de Rafael
2020|Vaticano|100 años de Juan Pablo II
2020|Chipre|30 años del Instituto de Neurología y Genética
2021|Andorra|Cuidemos a nuestros mayores
2021|Andorra|Virgen de Meritxell
2021|Alemania|Sajonia-Anhalt
2021|Bélgica|500 años de la ordenanza monetaria de Carlos V
2021|Bélgica|100 años de la Unión Económica Belgo-Luxemburguesa
2021|Estonia|El lobo
2021|Estonia|Pueblos ugrofineses
2021|Finlandia|100 años de la autonomía de Åland
2021|Finlandia|Periodismo y comunicación abierta
2021|Francia|Juegos Olímpicos de París 2024
2021|Francia|UNICEF
2021|Grecia|200 años de la Revolución griega
2021|Italia|150 años de Roma capital
2021|Italia|Profesionales sanitarios
2021|Letonia|100 años del reconocimiento de Letonia
2021|Lituania|Dzūkija
2021|Lituania|Reserva de la biosfera de Žuvintas
2021|Luxemburgo|40 años de la boda del Gran Duque Enrique
2021|Luxemburgo|100 años del Gran Duque Juan
2021|Malta|Templos de Tarxien
2021|Malta|Héroes de la pandemia
2021|Mónaco|10 años de la boda de Alberto II y Charlène
2021|Portugal|Juegos Olímpicos de Tokio
2021|Portugal|Presidencia portuguesa de la UE
2021|San Marino|550 años de Durero
2021|San Marino|450 años de Caravaggio
2021|Eslovaquia|100 años de Alexander Dubček
2021|Eslovenia|200 años del Museo de Carniola
2021|Vaticano|700 años de la muerte de Dante
2021|Vaticano|450 años de Caravaggio
2022|Andorra|La leyenda de Carlomagno
2022|Andorra|10 años del acuerdo monetario con la UE
2022|Lituania|Suvalkija
2022|Estonia|Ucrania y libertad
2022|Finlandia|Investigación del clima
2022|Malta|Resolución 1325 de la ONU
2022|San Marino|530 años de la muerte de Piero della Francesca
2022|San Marino|200 años de la muerte de Canova
2022|Eslovaquia|300 años de la primera máquina de vapor
2022|Mónaco|100 años de la muerte de Alberto I
2022|Francia|Juegos Olímpicos de París 2024
2022|Vaticano|25 años de la muerte de la Madre Teresa
2022|Grecia|200 años de la primera Constitución griega
2022|Lituania|100 años del baloncesto
2022|Finlandia|100 años del Ballet Nacional
2022|Bélgica|Homenaje a los sanitarios (COVID-19)
2022|Malta|Hipogeo de Ħal Saflieni
2022|Letonia|100 años del Banco de Letonia
2022|Luxemburgo|10 años de la boda de Guillermo y Estefanía
2022|Estonia|150 años de la Sociedad de Literatos Estonios
2022|Portugal|100 años de la travesía aérea del Atlántico Sur
2022|Vaticano|125 años de Pablo VI
2022|Francia|90 años de Jacques Chirac
2022|Italia|30 años de la muerte de Falcone y Borsellino
2022|Italia|170 años de la Policía italiana
2022|Alemania|Turingia
2022|Luxemburgo|50 años de la bandera nacional
2022|Eslovenia|150 años de Jože Plečnik
2023|Andorra|Fiestas del fuego del solsticio (Fallas)
2023|Andorra|30 años en la ONU
2023|Eslovenia|150 años de Josip Plemelj
2023|Portugal|La paz
2023|Chipre|60 años del Banco Central de Chipre
2023|Finlandia|Servicios sociales y de salud
2023|Eslovaquia|200 años de la diligencia Viena-Bratislava
2023|Bélgica|75 años del sufragio femenino
2023|Croacia|Introducción del euro
2023|San Marino|500 años de la muerte de Luca Signorelli
2023|Portugal|Jornada Mundial de la Juventud
2023|Irlanda|50 años en la UE
2023|Grecia|100 años de Maria Callas
2023|Grecia|150 años de Constantin Carathéodory
2023|Estonia|La golondrina
2023|Francia|Mundial de Rugby 2023
2023|Malta|Llegada de los franceses (1798)
2023|Malta|550 años de Copérnico
2023|Mónaco|100 años de Rainiero III
2023|Bélgica|Año del Art Nouveau
2023|Vaticano|150 años de la muerte de Alessandro Manzoni
2023|Vaticano|500 años de la muerte de Perugino
2023|Letonia|Girasol de Ucrania
2023|Finlandia|Ley de Conservación de la Naturaleza
2023|San Marino|500 años de la muerte de Perugino
2023|Lituania|Juntos con Ucrania
2023|Alemania|1275 años de Carlomagno
2023|Eslovaquia|100 años de la primera transfusión de sangre
2023|Luxemburgo|175 años del Parlamento
2023|Luxemburgo|25 años del Gran Duque Enrique en el COI
2023|Francia|Juegos Olímpicos de París 2024
2023|Italia|100 años de la Fuerza Aérea
2023|Italia|150 años de la muerte de Alessandro Manzoni
2023|Alemania|Hamburgo (Elbphilharmonie)
2024|Lituania|Jardines de paja (sodai)
2024|Chipre|20 años en la UE
2024|Andorra|100 años de esquí en Andorra
2024|Andorra|Mundial de Bicicleta de Montaña UCI 2024
2024|Finlandia|Arquitectura finlandesa
2024|Letonia|Himmeli (adorno de Navidad)
2024|Eslovenia|250 años de la Biblioteca Nacional y Universitaria
2024|Vaticano|750 años de la muerte de Santo Tomás de Aquino
2024|Croacia|500 años de Marko Marulić
2024|Eslovaquia|100 años del Maratón de la Paz de Košice
2024|San Marino|530 años de la muerte de Ghirlandaio
2024|Portugal|Juegos Olímpicos de París 2024
2024|Grecia|50 años de la democracia
2024|Grecia|150 años de Penélope Delta
2024|Malta|La abeja maltesa
2024|Finlandia|Elecciones y democracia
2024|Estonia|El aciano (flor nacional)
2024|Mónaco|500 años del tratado con Carlos V
2024|Croacia|Varaždin
2024|Malta|La Ciudadela de Gozo
2024|Francia|Torre Eiffel
2024|Vaticano|150 años de Guglielmo Marconi
2024|Bélgica|Lucha contra el cáncer
2024|Portugal|50 años del 25 de Abril
2024|San Marino|50 años de la Declaración de Derechos del Ciudadano
2024|Bélgica|Presidencia belga de la UE
2024|Alemania|175 años de la Constitución de Fráncfort
2024|Luxemburgo|175 años de la muerte de Guillermo II
2024|Luxemburgo|100 años de la moneda Feierstéppler
2024|Francia|Juegos Olímpicos de París 2024 (lucha)
2024|Italia|250 años de la Guardia di Finanza
2024|Italia|Rita Levi-Montalcini
2024|Alemania|Mecklemburgo-Pomerania Occidental
2025|Lituania|Lituania Menor
2025|Eslovenia|100 años de Miki Muster
2025|Mónaco|Marquesado de los Baux
2025|Croacia|Arena de Pula
2025|Finlandia|Encuentro atlético Finlandia-Suecia
2025|Francia|Notre-Dame
2025|San Marino|550 años de Miguel Ángel
2025|Malta|Mdina
2025|Grecia|Laskarina Bubulina
2025|Grecia|Mikis Theodorakis
2025|Croacia|1100 años del Reino de Croacia (rey Tomislav)
2025|Bélgica|Circuito de Spa-Francorchamps
2025|Andorra|Juegos de los Pequeños Estados de Europa
2025|Andorra|El quebrantahuesos
2025|Estonia|500 años del primer libro en estonio
2025|Vaticano|550 años de Miguel Ángel
2025|Vaticano|Sede vacante 2025
2025|Vaticano|Jubileo 2025
2025|Portugal|El escultismo
2025|Malta|El buey maltés
2025|Mónaco|Condado de Carladès
2025|Finlandia|Visitas de Estado y diplomacia
2025|Portugal|Desarrollo sostenible
2025|Lituania|Defensa
2025|San Marino|Jubileo 2025
2025|Luxemburgo|75 años de la Declaración Schuman
2025|Luxemburgo|25 años del Gran Duque Enrique en el trono
2025|Eslovaquia|100 años del Europeo de hockey sobre hielo
2025|Italia|Jubileo 2025
2025|Italia|Gira mundial del Amerigo Vespucci
2025|Francia|Museo del Louvre
2025|Alemania|Sarre
2025|Alemania|35 años de la unidad alemana
2025|Bélgica|Lotería Nacional
2025|Letonia|Sēlija
2026|Francia|400 años de la Marina francesa
2026|Francia|80 años de El Principito
2026|Alemania|Bremen (Klimahaus Bremerhaven)
2026|Chipre|Presidencia chipriota de la UE
2005|España|Don Quijote
2010|España|Mezquita de Córdoba
2011|España|Alhambra de Granada
2012|España|Catedral de Burgos
2013|España|Monasterio de El Escorial
2014|España|Park Güell
2014|España|Proclamación de Felipe VI
2015|España|Cueva de Altamira
2016|España|Acueducto de Segovia
2017|España|Monumentos de Oviedo (Santa María del Naranco)
2018|España|Santiago de Compostela
2018|España|50 años de Felipe VI
2019|España|Murallas de Ávila
2020|España|Mudéjar de Aragón
2021|España|Toledo
2022|España|Garajonay
2022|España|500 años de la primera vuelta al mundo
2023|España|Cáceres
2023|España|Presidencia española de la UE
2024|España|Catedral y Alcázar de Sevilla
2024|España|200 años de la Policía Nacional
2025|España|Salamanca
2026|España|Monasterio de Poblet
2026|España|Inclusión de las personas con discapacidad
`;
var out = [];
L.trim().split("\n").forEach(function(l){ var p = l.split("|"); out.push({anio: p[0], pais: p[1], tema: p[2]}); });
COMUNES.forEach(function(c){ c[2].split(",").forEach(function(pa){ out.push({anio: c[0], pais: pa, tema: c[1], comun: true}); }); });
return out;
})();
