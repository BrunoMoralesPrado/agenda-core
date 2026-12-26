export interface CountryCallingCode {
  readonly iso: string;
  readonly name: string;
  readonly dialCode: string;
}

export const DEFAULT_COUNTRY_ISO = "MX";

export const FREQUENT_COUNTRY_ISOS: readonly string[] = [
  "MX",
  "US",
  "ES",
  "CO",
  "AR",
  "CL",
  "PE",
  "CA",
  "BR",
  "GB"
];

export const COUNTRY_CALLING_CODES: readonly CountryCallingCode[] = [
  { iso: "AF", name: "Afganistán", dialCode: "+93" },
  { iso: "AL", name: "Albania", dialCode: "+355" },
  { iso: "DE", name: "Alemania", dialCode: "+49" },
  { iso: "AD", name: "Andorra", dialCode: "+376" },
  { iso: "AO", name: "Angola", dialCode: "+244" },
  { iso: "AI", name: "Anguila", dialCode: "+1" },
  { iso: "AG", name: "Antigua y Barbuda", dialCode: "+1" },
  { iso: "SA", name: "Arabia Saudita", dialCode: "+966" },
  { iso: "DZ", name: "Argelia", dialCode: "+213" },
  { iso: "AR", name: "Argentina", dialCode: "+54" },
  { iso: "AM", name: "Armenia", dialCode: "+374" },
  { iso: "AW", name: "Aruba", dialCode: "+297" },
  { iso: "AU", name: "Australia", dialCode: "+61" },
  { iso: "AT", name: "Austria", dialCode: "+43" },
  { iso: "AZ", name: "Azerbaiyán", dialCode: "+994" },
  { iso: "BS", name: "Bahamas", dialCode: "+1" },
  { iso: "BD", name: "Bangladés", dialCode: "+880" },
  { iso: "BB", name: "Barbados", dialCode: "+1" },
  { iso: "BH", name: "Baréin", dialCode: "+973" },
  { iso: "BE", name: "Bélgica", dialCode: "+32" },
  { iso: "BZ", name: "Belice", dialCode: "+501" },
  { iso: "BJ", name: "Benín", dialCode: "+229" },
  { iso: "BM", name: "Bermudas", dialCode: "+1" },
  { iso: "BY", name: "Bielorrusia", dialCode: "+375" },
  { iso: "BO", name: "Bolivia", dialCode: "+591" },
  { iso: "BA", name: "Bosnia y Herzegovina", dialCode: "+387" },
  { iso: "BW", name: "Botsuana", dialCode: "+267" },
  { iso: "BR", name: "Brasil", dialCode: "+55" },
  { iso: "BN", name: "Brunéi", dialCode: "+673" },
  { iso: "BG", name: "Bulgaria", dialCode: "+359" },
  { iso: "BF", name: "Burkina Faso", dialCode: "+226" },
  { iso: "BI", name: "Burundi", dialCode: "+257" },
  { iso: "BT", name: "Bután", dialCode: "+975" },
  { iso: "CV", name: "Cabo Verde", dialCode: "+238" },
  { iso: "KH", name: "Camboya", dialCode: "+855" },
  { iso: "CM", name: "Camerún", dialCode: "+237" },
  { iso: "CA", name: "Canadá", dialCode: "+1" },
  { iso: "BQ", name: "Caribe neerlandés", dialCode: "+599" },
  { iso: "QA", name: "Catar", dialCode: "+974" },
  { iso: "TD", name: "Chad", dialCode: "+235" },
  { iso: "CL", name: "Chile", dialCode: "+56" },
  { iso: "CN", name: "China", dialCode: "+86" },
  { iso: "CY", name: "Chipre", dialCode: "+357" },
  { iso: "VA", name: "Ciudad del Vaticano", dialCode: "+379" },
  { iso: "CO", name: "Colombia", dialCode: "+57" },
  { iso: "KM", name: "Comoras", dialCode: "+269" },
  { iso: "KP", name: "Corea del Norte", dialCode: "+850" },
  { iso: "KR", name: "Corea del Sur", dialCode: "+82" },
  { iso: "CI", name: "Costa de Marfil", dialCode: "+225" },
  { iso: "CR", name: "Costa Rica", dialCode: "+506" },
  { iso: "HR", name: "Croacia", dialCode: "+385" },
  { iso: "CU", name: "Cuba", dialCode: "+53" },
  { iso: "CW", name: "Curazao", dialCode: "+599" },
  { iso: "DK", name: "Dinamarca", dialCode: "+45" },
  { iso: "DM", name: "Dominica", dialCode: "+1" },
  { iso: "EC", name: "Ecuador", dialCode: "+593" },
  { iso: "EG", name: "Egipto", dialCode: "+20" },
  { iso: "SV", name: "El Salvador", dialCode: "+503" },
  { iso: "AE", name: "Emiratos Árabes Unidos", dialCode: "+971" },
  { iso: "ER", name: "Eritrea", dialCode: "+291" },
  { iso: "SK", name: "Eslovaquia", dialCode: "+421" },
  { iso: "SI", name: "Eslovenia", dialCode: "+386" },
  { iso: "ES", name: "España", dialCode: "+34" },
  { iso: "US", name: "Estados Unidos", dialCode: "+1" },
  { iso: "EE", name: "Estonia", dialCode: "+372" },
  { iso: "SZ", name: "Esuatini", dialCode: "+268" },
  { iso: "ET", name: "Etiopía", dialCode: "+251" },
  { iso: "PH", name: "Filipinas", dialCode: "+63" },
  { iso: "FI", name: "Finlandia", dialCode: "+358" },
  { iso: "FJ", name: "Fiyi", dialCode: "+679" },
  { iso: "FR", name: "Francia", dialCode: "+33" },
  { iso: "GA", name: "Gabón", dialCode: "+241" },
  { iso: "GM", name: "Gambia", dialCode: "+220" },
  { iso: "GE", name: "Georgia", dialCode: "+995" },
  { iso: "GH", name: "Ghana", dialCode: "+233" },
  { iso: "GI", name: "Gibraltar", dialCode: "+350" },
  { iso: "GD", name: "Granada", dialCode: "+1" },
  { iso: "GR", name: "Grecia", dialCode: "+30" },
  { iso: "GL", name: "Groenlandia", dialCode: "+299" },
  { iso: "GP", name: "Guadalupe", dialCode: "+590" },
  { iso: "GU", name: "Guam", dialCode: "+1" },
  { iso: "GT", name: "Guatemala", dialCode: "+502" },
  { iso: "GF", name: "Guayana Francesa", dialCode: "+594" },
  { iso: "GG", name: "Guernesey", dialCode: "+44" },
  { iso: "GN", name: "Guinea", dialCode: "+224" },
  { iso: "GQ", name: "Guinea Ecuatorial", dialCode: "+240" },
  { iso: "GW", name: "Guinea-Bisáu", dialCode: "+245" },
  { iso: "GY", name: "Guyana", dialCode: "+592" },
  { iso: "HT", name: "Haití", dialCode: "+509" },
  { iso: "HN", name: "Honduras", dialCode: "+504" },
  { iso: "HK", name: "Hong Kong", dialCode: "+852" },
  { iso: "HU", name: "Hungría", dialCode: "+36" },
  { iso: "IN", name: "India", dialCode: "+91" },
  { iso: "ID", name: "Indonesia", dialCode: "+62" },
  { iso: "IQ", name: "Irak", dialCode: "+964" },
  { iso: "IR", name: "Irán", dialCode: "+98" },
  { iso: "IE", name: "Irlanda", dialCode: "+353" },
  { iso: "IM", name: "Isla de Man", dialCode: "+44" },
  { iso: "CX", name: "Isla de Navidad", dialCode: "+61" },
  { iso: "NF", name: "Isla Norfolk", dialCode: "+672" },
  { iso: "IS", name: "Islandia", dialCode: "+354" },
  { iso: "AX", name: "Islas Aland", dialCode: "+358" },
  { iso: "KY", name: "Islas Caimán", dialCode: "+1" },
  { iso: "CC", name: "Islas Cocos", dialCode: "+61" },
  { iso: "CK", name: "Islas Cook", dialCode: "+682" },
  { iso: "FO", name: "Islas Feroe", dialCode: "+298" },
  { iso: "FK", name: "Islas Malvinas", dialCode: "+500" },
  { iso: "MP", name: "Islas Marianas del Norte", dialCode: "+1" },
  { iso: "MH", name: "Islas Marshall", dialCode: "+692" },
  { iso: "PN", name: "Islas Pitcairn", dialCode: "+64" },
  { iso: "SB", name: "Islas Salomón", dialCode: "+677" },
  { iso: "TC", name: "Islas Turcas y Caicos", dialCode: "+1" },
  { iso: "VG", name: "Islas Vírgenes Británicas", dialCode: "+1" },
  { iso: "VI", name: "Islas Vírgenes Estadounidenses", dialCode: "+1" },
  { iso: "IL", name: "Israel", dialCode: "+972" },
  { iso: "IT", name: "Italia", dialCode: "+39" },
  { iso: "JM", name: "Jamaica", dialCode: "+1" },
  { iso: "JP", name: "Japón", dialCode: "+81" },
  { iso: "JE", name: "Jersey", dialCode: "+44" },
  { iso: "JO", name: "Jordania", dialCode: "+962" },
  { iso: "KZ", name: "Kazajistán", dialCode: "+7" },
  { iso: "KE", name: "Kenia", dialCode: "+254" },
  { iso: "KG", name: "Kirguistán", dialCode: "+996" },
  { iso: "KI", name: "Kiribati", dialCode: "+686" },
  { iso: "XK", name: "Kosovo", dialCode: "+383" },
  { iso: "KW", name: "Kuwait", dialCode: "+965" },
  { iso: "LA", name: "Laos", dialCode: "+856" },
  { iso: "LS", name: "Lesoto", dialCode: "+266" },
  { iso: "LV", name: "Letonia", dialCode: "+371" },
  { iso: "LB", name: "Líbano", dialCode: "+961" },
  { iso: "LR", name: "Liberia", dialCode: "+231" },
  { iso: "LY", name: "Libia", dialCode: "+218" },
  { iso: "LI", name: "Liechtenstein", dialCode: "+423" },
  { iso: "LT", name: "Lituania", dialCode: "+370" },
  { iso: "LU", name: "Luxemburgo", dialCode: "+352" },
  { iso: "MO", name: "Macao", dialCode: "+853" },
  { iso: "MK", name: "Macedonia del Norte", dialCode: "+389" },
  { iso: "MG", name: "Madagascar", dialCode: "+261" },
  { iso: "MY", name: "Malasia", dialCode: "+60" },
  { iso: "MW", name: "Malaui", dialCode: "+265" },
  { iso: "MV", name: "Maldivas", dialCode: "+960" },
  { iso: "ML", name: "Mali", dialCode: "+223" },
  { iso: "MT", name: "Malta", dialCode: "+356" },
  { iso: "MA", name: "Marruecos", dialCode: "+212" },
  { iso: "MQ", name: "Martinica", dialCode: "+596" },
  { iso: "MU", name: "Mauricio", dialCode: "+230" },
  { iso: "MR", name: "Mauritania", dialCode: "+222" },
  { iso: "YT", name: "Mayotte", dialCode: "+262" },
  { iso: "MX", name: "México", dialCode: "+52" },
  { iso: "FM", name: "Micronesia", dialCode: "+691" },
  { iso: "MD", name: "Moldavia", dialCode: "+373" },
  { iso: "MC", name: "Mónaco", dialCode: "+377" },
  { iso: "MN", name: "Mongolia", dialCode: "+976" },
  { iso: "ME", name: "Montenegro", dialCode: "+382" },
  { iso: "MS", name: "Montserrat", dialCode: "+1" },
  { iso: "MZ", name: "Mozambique", dialCode: "+258" },
  { iso: "MM", name: "Myanmar (Birmania)", dialCode: "+95" },
  { iso: "NA", name: "Namibia", dialCode: "+264" },
  { iso: "NR", name: "Nauru", dialCode: "+674" },
  { iso: "NP", name: "Nepal", dialCode: "+977" },
  { iso: "NI", name: "Nicaragua", dialCode: "+505" },
  { iso: "NE", name: "Níger", dialCode: "+227" },
  { iso: "NG", name: "Nigeria", dialCode: "+234" },
  { iso: "NU", name: "Niue", dialCode: "+683" },
  { iso: "NO", name: "Noruega", dialCode: "+47" },
  { iso: "NC", name: "Nueva Caledonia", dialCode: "+687" },
  { iso: "NZ", name: "Nueva Zelanda", dialCode: "+64" },
  { iso: "OM", name: "Omán", dialCode: "+968" },
  { iso: "NL", name: "Países Bajos", dialCode: "+31" },
  { iso: "PK", name: "Pakistán", dialCode: "+92" },
  { iso: "PW", name: "Palaos", dialCode: "+680" },
  { iso: "PS", name: "Palestina", dialCode: "+970" },
  { iso: "PA", name: "Panamá", dialCode: "+507" },
  { iso: "PG", name: "Papúa Nueva Guinea", dialCode: "+675" },
  { iso: "PY", name: "Paraguay", dialCode: "+595" },
  { iso: "PE", name: "Perú", dialCode: "+51" },
  { iso: "PF", name: "Polinesia Francesa", dialCode: "+689" },
  { iso: "PL", name: "Polonia", dialCode: "+48" },
  { iso: "PT", name: "Portugal", dialCode: "+351" },
  { iso: "PR", name: "Puerto Rico", dialCode: "+1" },
  { iso: "GB", name: "Reino Unido", dialCode: "+44" },
  { iso: "CF", name: "República Centroafricana", dialCode: "+236" },
  { iso: "CZ", name: "República Checa", dialCode: "+420" },
  { iso: "CG", name: "República del Congo", dialCode: "+242" },
  { iso: "CD", name: "República Democrática del Congo", dialCode: "+243" },
  { iso: "DO", name: "República Dominicana", dialCode: "+1" },
  { iso: "RE", name: "Reunión", dialCode: "+262" },
  { iso: "RW", name: "Ruanda", dialCode: "+250" },
  { iso: "RO", name: "Rumania", dialCode: "+40" },
  { iso: "RU", name: "Rusia", dialCode: "+7" },
  { iso: "EH", name: "Sáhara Occidental", dialCode: "+212" },
  { iso: "WS", name: "Samoa", dialCode: "+685" },
  { iso: "AS", name: "Samoa Americana", dialCode: "+1" },
  { iso: "BL", name: "San Bartolomé", dialCode: "+590" },
  { iso: "KN", name: "San Cristóbal y Nieves", dialCode: "+1" },
  { iso: "SM", name: "San Marino", dialCode: "+378" },
  { iso: "MF", name: "San Martín (Francia)", dialCode: "+590" },
  { iso: "SX", name: "San Martín (Países Bajos)", dialCode: "+1" },
  { iso: "PM", name: "San Pedro y Miquelón", dialCode: "+508" },
  { iso: "VC", name: "San Vicente y las Granadinas", dialCode: "+1" },
  { iso: "SH", name: "Santa Elena", dialCode: "+290" },
  { iso: "LC", name: "Santa Lucía", dialCode: "+1" },
  { iso: "ST", name: "Santo Tomé y Príncipe", dialCode: "+239" },
  { iso: "SN", name: "Senegal", dialCode: "+221" },
  { iso: "RS", name: "Serbia", dialCode: "+381" },
  { iso: "SC", name: "Seychelles", dialCode: "+248" },
  { iso: "SL", name: "Sierra Leona", dialCode: "+232" },
  { iso: "SG", name: "Singapur", dialCode: "+65" },
  { iso: "SY", name: "Siria", dialCode: "+963" },
  { iso: "SO", name: "Somalia", dialCode: "+252" },
  { iso: "LK", name: "Sri Lanka", dialCode: "+94" },
  { iso: "ZA", name: "Sudáfrica", dialCode: "+27" },
  { iso: "SD", name: "Sudán", dialCode: "+249" },
  { iso: "SS", name: "Sudán del Sur", dialCode: "+211" },
  { iso: "SE", name: "Suecia", dialCode: "+46" },
  { iso: "CH", name: "Suiza", dialCode: "+41" },
  { iso: "SR", name: "Surinam", dialCode: "+597" },
  { iso: "SJ", name: "Svalbard y Jan Mayen", dialCode: "+47" },
  { iso: "TH", name: "Tailandia", dialCode: "+66" },
  { iso: "TW", name: "Taiwán", dialCode: "+886" },
  { iso: "TZ", name: "Tanzania", dialCode: "+255" },
  { iso: "TJ", name: "Tayikistán", dialCode: "+992" },
  { iso: "IO", name: "Territorio Británico del Océano Índico", dialCode: "+246" },
  { iso: "TL", name: "Timor Oriental", dialCode: "+670" },
  { iso: "TG", name: "Togo", dialCode: "+228" },
  { iso: "TK", name: "Tokelau", dialCode: "+690" },
  { iso: "TO", name: "Tonga", dialCode: "+676" },
  { iso: "TT", name: "Trinidad y Tobago", dialCode: "+1" },
  { iso: "TN", name: "Túnez", dialCode: "+216" },
  { iso: "TM", name: "Turkmenistán", dialCode: "+993" },
  { iso: "TR", name: "Turquía", dialCode: "+90" },
  { iso: "TV", name: "Tuvalu", dialCode: "+688" },
  { iso: "UA", name: "Ucrania", dialCode: "+380" },
  { iso: "UG", name: "Uganda", dialCode: "+256" },
  { iso: "UY", name: "Uruguay", dialCode: "+598" },
  { iso: "UZ", name: "Uzbekistán", dialCode: "+998" },
  { iso: "VU", name: "Vanuatu", dialCode: "+678" },
  { iso: "VE", name: "Venezuela", dialCode: "+58" },
  { iso: "VN", name: "Vietnam", dialCode: "+84" },
  { iso: "WF", name: "Wallis y Futuna", dialCode: "+681" },
  { iso: "YE", name: "Yemen", dialCode: "+967" },
  { iso: "DJ", name: "Yibuti", dialCode: "+253" },
  { iso: "ZM", name: "Zambia", dialCode: "+260" },
  { iso: "ZW", name: "Zimbabue", dialCode: "+263" }
];

const FALLBACK_COUNTRY: CountryCallingCode = {
  iso: "MX",
  name: "México",
  dialCode: "+52"
};

const COUNTRY_BY_ISO = new Map<string, CountryCallingCode>(
  COUNTRY_CALLING_CODES.map((country) => [country.iso, country])
);

const COUNTRIES_BY_DIAL_DIGITS: ReadonlyArray<
  readonly [string, readonly CountryCallingCode[]]
> = (() => {
  const buckets = new Map<string, CountryCallingCode[]>();
  for (const country of COUNTRY_CALLING_CODES) {
    const digits = country.dialCode.slice(1);
    const list = buckets.get(digits);
    if (list) {
      list.push(country);
    } else {
      buckets.set(digits, [country]);
    }
  }
  return Array.from(buckets.entries()).sort(
    ([digitsA], [digitsB]) => digitsB.length - digitsA.length
  );
})();

export function getCountryByIso(iso: string): CountryCallingCode {
  const normalized = iso.trim().toUpperCase();
  return (
    COUNTRY_BY_ISO.get(normalized) ??
    COUNTRY_BY_ISO.get(DEFAULT_COUNTRY_ISO) ??
    FALLBACK_COUNTRY
  );
}

const BIDI_CONTROL_CHARS_PATTERN = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const PRIMARY_SHARED_DIAL_CODE_ISO: Readonly<Record<string, string>> = {
  "1": "US",
  "7": "RU",
  "44": "GB",
  "47": "NO",
  "61": "AU",
  "64": "NZ",
  "212": "MA",
  "262": "RE",
  "358": "FI",
  "590": "GP",
  "599": "CW"
};

export function findCountryByPhonePrefix(
  raw: string,
  fallbackIso?: string
): { country: CountryCallingCode; localDigits: string } | null {
  const cleaned = raw.replace(BIDI_CONTROL_CHARS_PATTERN, "").trim();
  let digitsAfterPrefix: string;

  if (cleaned.startsWith("+")) {
    digitsAfterPrefix = cleaned.slice(1).replace(/[^0-9]/g, "");
  } else if (cleaned.startsWith("00")) {
    digitsAfterPrefix = cleaned.slice(2).replace(/[^0-9]/g, "");
  } else {
    return null;
  }

  if (digitsAfterPrefix.length === 0 || digitsAfterPrefix.startsWith("0")) {
    return null;
  }

  const normalizedFallback = fallbackIso?.trim().toUpperCase();

  for (const [dialDigits, candidates] of COUNTRIES_BY_DIAL_DIGITS) {
    if (!digitsAfterPrefix.startsWith(dialDigits)) {
      continue;
    }

    let selected: CountryCallingCode | undefined;

    if (normalizedFallback) {
      selected = candidates.find(
        (candidate) => candidate.iso === normalizedFallback
      );
    }

    if (!selected) {
      for (const frequentIso of FREQUENT_COUNTRY_ISOS) {
        const frequentMatch = candidates.find(
          (candidate) => candidate.iso === frequentIso
        );
        if (frequentMatch) {
          selected = frequentMatch;
          break;
        }
      }
    }

    if (!selected) {
      const primaryIso = PRIMARY_SHARED_DIAL_CODE_ISO[dialDigits];
      if (primaryIso) {
        selected = candidates.find(
          (candidate) => candidate.iso === primaryIso
        );
      }
    }

    const chosen = selected ?? candidates[0];
    if (!chosen) {
      continue;
    }

    return {
      country: chosen,
      localDigits: digitsAfterPrefix.slice(dialDigits.length)
    };
  }

  return null;
}
