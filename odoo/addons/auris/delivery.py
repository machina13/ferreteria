"""Pure delivery quantity validation; stock moves are not touched here."""
import math
from decimal import Decimal, InvalidOperation

def delivery_update(payload, requested=None):
    """Return cumulative quantities and completion. requested=None means full remainder."""
    expected = {}
    for line in payload.get('lines', []):
        key = str(int(line['id']))
        if key in expected:
            raise ValueError('SKU duplicado en voucher')
        expected[key] = Decimal(str(line['qty']))
    if not expected or payload.get('delivery'):
        raise ValueError('Entrega ya confirmada o voucher sin líneas')
    old = payload.get('delivery_lines') or {}
    prior = {key: Decimal(str(old.get(key, 0))) for key in expected}
    if any(not n.is_finite() or n < 0 or n > expected[k] for k,n in prior.items()):
        raise ValueError('Historial de entrega inconsistente')
    if requested is None:
        requested = [{'id': int(k), 'qty': expected[k]-prior[k]} for k in expected if expected[k]>prior[k]]
    if not isinstance(requested,list) or not requested or len(requested)>len(expected):
        raise ValueError('Indique cantidades a entregar')
    seen=set()
    for row in requested:
        try:
            key=str(int(row['id']))
            qty=Decimal(str(row['qty']))
        except (ValueError, TypeError, KeyError, InvalidOperation):
            raise ValueError('Cantidad inválida')
        if key not in expected or key in seen or not qty.is_finite() or qty<=0 or prior[key]+qty>expected[key]:
            raise ValueError('Cantidad inválida o superior al pendiente')
        seen.add(key)
        prior[key]+=qty
    return {k:float(v) for k,v in prior.items()}, all(prior[k]==expected[k] for k in expected)

