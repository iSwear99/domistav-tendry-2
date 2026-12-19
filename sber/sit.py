"""Stahování veřejných stránek: každému webu jeho tempo, odmítnutí se respektuje."""
import threading, time, urllib.error, urllib.parse, urllib.request

AGENT = "verejne-zakazky-monitor/1.0 (interni prehled verejnych zakazek)"
# nejmenší rozestup dotazů v sekundách; NEN a PVU ho samy uvádějí v robots.txt, Tender arena a Gordion rychlejší čtení odmítají
TEMPO = {"nen.nipez.cz": 10, "vhodne-uverejneni.cz": 30, "tenderarena.cz": 12, "egordion.cz": 12}
MAX = 60 * 1024 * 1024


class Odmitnuto(Exception):
    """Web dotazy odmítá (429, 403) nebo neodpovídá."""


class ChybaServeru(Exception):
    """Vadná jediná stránka (500, 502): web odpovídá dál, ale o obsahu to nic neříká."""


def web(u):
    return urllib.parse.urlsplit(u).netloc.lower().removeprefix("www.")


def otevri(u):
    u = urllib.parse.quote(u, safe=":/?&=%#;,+@~!$'()*[]")
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": AGENT}), timeout=90) as r:
            b = r.read(MAX + 1)
        return b if len(b) <= MAX else None
    except urllib.error.HTTPError as e:
        if e.code in (403, 429, 503):
            raise Odmitnuto(str(e.code))
        if e.code >= 500:
            raise ChybaServeru(str(e.code))
        return None
    except (OSError, ValueError) as e:
        raise Odmitnuto(type(e).__name__)


class Sit:
    def __init__(self, otevri=otevri, hodiny=time.monotonic, spi=time.sleep):
        self.otevri, self.hodiny, self.spi = otevri, hodiny, spi
        self.naposled, self.chyby, self.zamky, self.zamek, self.vadne = {}, {}, {}, threading.Lock(), set()

    def mrtvy(self, u):
        return self.chyby.get(web(u), 0) >= 3

    def odmitl(self, u):
        """Poslední dotaz na web skončil odmítnutím nebo výpadkem, ne odpovědí, že stránka neexistuje."""
        return self.chyby.get(web(u), 0) > 0

    def neni(self, u):
        """Web odpověděl, že stránka neexistuje. Výpadek ani chyba serveru to neznamená."""
        return not self.odmitl(u) and u not in self.vadne

    def get(self, u):
        """Obsah, nebo None. Po třech odmítnutích za sebou dá web do konce běhu pokoj."""
        if not str(u).startswith(("http://", "https://")):
            return None
        w = web(u)
        with self.zamek:
            z = self.zamky.setdefault(w, threading.Lock())
        with z:
            if self.mrtvy(u):
                return None
            tempo = TEMPO.get(w, 1.5)
            if w in self.naposled and (d := self.naposled[w] + tempo * (1 + 3 * self.chyby.get(w, 0)) - self.hodiny()) > 0:
                self.spi(d)
            try:
                b = self.otevri(u)
                self.chyby[w] = 0
                self.vadne.discard(u)
                return b
            except ChybaServeru:
                self.chyby[w] = 0
                self.vadne.add(u)
                return None
            except Odmitnuto:
                self.chyby[w] = self.chyby.get(w, 0) + 1
                return None
            finally:
                self.naposled[w] = self.hodiny()
