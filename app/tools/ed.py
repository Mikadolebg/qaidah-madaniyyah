"""Les 17 editions traduites qui partagent la mise en page francaise."""
C='fr ur id ms bn hi fa ru es it pt sq ha sw ff ml zh'.split()
def path(S,c): return f'{S}/dl/fr/book.pdf' if c=='fr' else f'{S}/dl16/{c}/book.pdf'
def index(c,p): return p+1 if c=='hi' and p>=99 else p   # page blanche en trop dans l'edition hindi
