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
  [`${PROCEDURES_FOLDER}/Image downlink.procedure`]: `title Image downlink
screen downlink

# Empties a full recorder. It can take two contacts: the satellite goes on by itself in the second.
check payload.storage > 50
check power.charge > 60
wait contact
send antenna.point
verify downlink.margin > 1.5 within 5 min
send downlink.start
verify downlink.sent > 99.9 within 300 min

# The images that nobody waits for.
wait contact
confirm Go for priority 3 as well?
wait contact
send downlink.all
verify downlink.sent > 99.9 within 300 min
wait contact
send downlink.repeat
verify downlink.damaged = 0 within 300 min

# Only what has arrived undamaged is deleted.
wait contact
send downlink.stop
send recorder.free
verify payload.storage < 25 within 1 min
note The recorder is free again. The images are in the archive.
`,
  [`${PROCEDURES_FOLDER}/Safe mode recovery.procedure`]: `title Safe mode recovery
screen recovery

# The satellite protected itself. Find out why before anything is switched on.
verify computer.safe = On within 5 min
wait contact
send events.read
note A sun sensor failed, and the satellite followed it.
check power.charge > 60
confirm Go for a recovery without sun sensor 2?

# First the Sun, with nothing but the coils.
wait contact
send sensor.exclude
send attitude.sun
verify attitude.sun < 1 within 15 min

# Each unit needs the ones before it.
wait contact
send heaters.auto
send wheels.on
wait 70 s
wait contact
send tracker.on
verify attitude.error < 0.05 within 3 min
wait contact
send safe.exit
verify computer.safe = Off within 1 min
wait contact
send xband.on
wait 1 min
wait contact
send camera.on
verify computer.units >= 18 within 3 min
wait contact
send payload.on
note Report the sun sensor to its makers.
`,
  [`${PROCEDURES_FOLDER}/Eclipse preparation.procedure`]: `title Eclipse preparation
screen power

# A cold battery switches its heater on in the shadow, when nothing charges it.
check power.forecast < 60
wait contact
send payload.off
send battery.preheat
verify thermal.battery > 19 within 90 min
verify power.forecast > 60 within 10 min
confirm The battery is warm. Go for the shadow?

verify power.array < 10 within 100 min
note In the shadow. Watch the charge.
verify power.array > 500 within 45 min
check power.charge > 60
wait contact
send payload.on
note Leave the preheating on until the battery has been looked at.
`,
  [`${PROCEDURES_FOLDER}/Wheel desaturation.procedure`]: `title Wheel desaturation
screen attitude

# Wheels that turn too fast cannot turn the satellite any more. The coils take the momentum out.
check attitude.fastest > 4000
check attitude.error < 0.05
wait contact
send payload.off
confirm Go for slowing the wheels?
wait contact
send coils.on
send wheels.slow
verify attitude.fastest < 1500 within 10 min
wait contact
send coils.off
verify attitude.error < 0.05 within 1 min
verify attitude.vibration < 1.5 within 1 min
wait contact
send payload.on
note At this rate the wheels are full again in about a day.
`,
  [`${PROCEDURES_FOLDER}/Debris avoidance.procedure`]: `title Debris avoidance
screen manoeuvre

# A small burn hours ahead moves the satellite by kilometres when it matters.
check orbit.miss < 1
confirm Go for a manoeuvre?
wait contact
send payload.off
send thrusters.heat
send attitude.burn
verify attitude.burn < 0.1 within 4 min
wait contact
send burn.load
verify propulsion.bed > 182 within 15 min

# Ignition is a minute after the command. The burn ends by itself.
wait contact
confirm All positions go for the burn?
wait contact
send burn.start
verify propulsion.gained > 0.119 within 3 min
verify orbit.miss > 5 within 1 min
wait contact
send thrusters.off
send attitude.nominal
verify attitude.burn > 87 within 4 min
wait contact
send payload.on
note Tell the screening service about the new orbit.
`,
};
