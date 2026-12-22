"""Send one confirmed subscription message via an isolated systemd credential."""
from email.message import EmailMessage
from email.headerregistry import Address
import json
import os
from pathlib import Path
import smtplib
import ssl
import sys


def main():
    conf = Path(os.environ["CREDENTIALS_DIRECTORY"]) / "edition-smtp"
    settings = dict(line.split("=", 1) for line in conf.read_text().splitlines() if "=" in line)
    user = settings["POETIO_SMTP_USER"]
    if settings["POETIO_SMTP_TLS"] != "ssl":
        raise ValueError("Implicit TLS required")
    with smtplib.SMTP_SSL(settings["POETIO_SMTP_HOST"], int(settings["POETIO_SMTP_PORT"]),
                          context=ssl.create_default_context(), timeout=12) as server:
        server.login(user, settings["POETIO_SMTP_PASSWORD"])
        if sys.argv[1:] == ["--check"]:
            if server.noop()[0] != 250:
                raise RuntimeError("NOOP failed")
            print("SMTP login and NOOP OK")
            return
        to, subject, body = json.load(sys.stdin)
        message = EmailMessage()
        message["From"] = Address("POETIO", addr_spec=user)
        message["To"] = Address(addr_spec=to)
        message["Subject"] = subject
        message.set_content(body)
        server.send_message(message)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(type(error).__name__, file=sys.stderr)
        sys.exit(1)

