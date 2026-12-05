"""Daily project checks; preserve the on-chain principal and lock methodology."""
from decimal import Decimal
import observatory
import supply_catalog as catalog
from badges import POOL_RAW


def vesting(now):
    verified = observatory.vesting(now)
    try:
        directory = catalog.vesting(now)
        if directory.get('nextUnlock'):
            verified['nextUnlock'] = directory['nextUnlock']
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return {**verified, 'source': 'TON Raffles'}


def staking(now, previous=None):
    previous = previous or {}
    main = observatory.staking(now)
    sources = dict(previous.get('sources', {}))
    failed = []
    for name, reader in (('JVault', catalog.jvault_staking), ('TON Raffles', catalog.raffles_staking)):
        try:
            sources[name] = reader(now)
        except (OSError, ValueError, KeyError, TypeError):
            failed.append(name)
    # The bespoke on-chain principal includes pending withdrawals. Replace,
    # rather than add to, the catalogue's value for that same pool.
    jvault = sources.get('JVault', {})
    positions = dict(jvault.get('positions', {}))
    positions[POOL_RAW] = main['principal']
    sources['JVault'] = {'asOf': min(now, jvault.get('asOf', now)) if 'JVault' in failed else now,
                        'source': 'JVault', 'positions': positions,
                        'principal': str(sum(Decimal(x) for x in positions.values()))}
    total = dict(positions)
    raffles = sources.get('TON Raffles', {})
    for address, amount in raffles.get('positions', {}).items():
        if address in total and Decimal(total[address]) != Decimal(amount):
            raise ValueError('Overlapping staking sources disagree')
        total[address] = amount
    return {**main, 'principal': str(sum(Decimal(x) for x in total.values())),
            'source': 'JVault', 'sources': sources, 'failed': failed,
            'proofAsOf': min((s['asOf'] for s in sources.values() if Decimal(s['principal']) > 0), default=now)}
