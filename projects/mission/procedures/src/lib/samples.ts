/** The folder of the procedures, which the Procedures view shows. */
export const PROCEDURES_FOLDER = '/Procedures';

/** The procedures that a new workspace starts with, by path. */
export const SAMPLE_PROCEDURES: Readonly<Record<string, string>> = {
  [`${PROCEDURES_FOLDER}/Battery recovery.procedure`]: `title Battery recovery

# For a battery that runs down although the satellite is healthy otherwise.
# The usual cause is a heater whose thermostat has failed with the heater on.
note Compare the battery heater with the battery temperature in the charts.
check thermal.heater = On
wait contact
send system.ping
confirm Go for a reset of the heater thermostat?
send heater.reset
verify thermal.heater = Off within 1 min

# The battery charges again once the satellite is back in sunlight.
verify power.charge > 66 within 60 min
note The battery is recovering. Acknowledge the alarm.
`,
  [`${PROCEDURES_FOLDER}/Contact check.procedure`]: `title Contact check

# A short procedure that changes nothing: a good first one to run.
wait contact
send system.ping
check comms.signal > 3
note The link is good.
`,
  [`${PROCEDURES_FOLDER}/Save power.procedure`]: `title Save power

# Gives the battery time to recover, at the cost of recorded data.
check power.charge < 80
wait contact
confirm Go for switching the payload off?
send payload.off
verify payload.recording = Off within 1 min
wait 20 min
wait contact
send payload.on
`,
};
