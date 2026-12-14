# Only validated tokens may be inserted into the Caddyfile.
function fail(msg) {
    print "Invalid proxy configuration: " msg > "/dev/stderr"
    exit 1
}

function domain(value, key,   labels,n,i) {
    value = tolower(value)
    n = split(value, labels, /[.]/)
    if (length(value) > 253 || n < 2 || labels[n] !~ /[a-z]/)
        fail(key " needs a DNS hostname without a scheme, path or port")
    for (i = 1; i <= n; i++)
        if (length(labels[i]) > 63 || labels[i] !~ /^[a-z0-9-]+$/ || labels[i] ~ /^-|-$/)
            fail(key " has an invalid DNS label")
    if (value in seen)
        fail(key " duplicates " seen[value] " (" value ")")
    seen[value] = key
    return value
}

BEGIN {
    domain(ENVIRON["DOMAIN"], "DOMAIN")
    if (ENVIRON["ROCO_DOMAIN"] != "") {
        domain(ENVIRON["ROCO_DOMAIN"], "ROCO_DOMAIN")
        if (toupper(ENVIRON["ROCO_MAX_REQUEST_SIZE"]) !~ /^[1-9][0-9]*([KMGT]I?)?B?$/)
            fail("ROCO_MAX_REQUEST_SIZE must be a positive size such as 32MB")
    }

    for (key in ENVIRON) {
        if (key !~ /^SITE_[0-9]+$/ || ENVIRON[key] == "") continue
        if (split(ENVIRON[key], parts, ",") != 3)
            fail(key " expects domain,service,port")
        host = domain(parts[1], key)
        service = parts[2]
        port = parts[3]
        if (length(service) > 63 || service !~ /^[A-Za-z0-9][A-Za-z0-9_-]*$/ ||
            service ~ /[-_]$/ || tolower(service) ~ /^(localhost|caddy|caddy-config)$/ || service ~ /^[0-9]+$/)
            fail(key " needs a Docker service name or network alias")
        if (port !~ /^[1-9][0-9]*$/ || port + 0 > 65535)
            fail(key " needs a port from 1 to 65535")
        printf "\n%s {\n", host
        print "\tencode zstd gzip"
        printf "\treverse_proxy %s:%s {\n", service, port
        print "\t\theader_up X-Real-IP {remote_host}"
        print "\t}"
        print "}"
    }
}
