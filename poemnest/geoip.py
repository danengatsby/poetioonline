"""Resolve one page of access records locally. No network lookups."""
import ipaddress
import json
import sys
import maxminddb


def lookup(reader, value):
    address = ipaddress.ip_address(value)
    if not address.is_global or address.is_multicast:
        return None
    data = reader.get(value) or {}
    city = data.get("city", {}).get("names", {}).get("en")
    region = (data.get("subdivisions") or [{}])[0].get("names", {}).get("en")
    country = data.get("country", {}).get("iso_code")
    if city or region or country:
        return {"city": city, "region": region, "country": country}


with maxminddb.open_database(sys.argv[1]) as reader:
    json.dump({ip: lookup(reader, ip) for ip in json.load(sys.stdin)}, sys.stdout)

