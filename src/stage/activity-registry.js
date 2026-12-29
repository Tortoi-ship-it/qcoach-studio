/**
 * QCoach Studio — Activity Registry & Authoritative Sequencing Adapter (M5.5.2)
 * Adapts existing authoritative curriculum, Skill Gym, Songbook, M4 Daily Plan,
 * and M3 Assessment sources into validated ActivityDescriptors without creating
 * a second drifting catalogue or inventing curriculum order.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getAssessmentContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') {
      try { return require('../core/assessment-contracts.js'); } catch (e) {}
    }
    return null;
  }

  function getDescriptorModule() {
    if (QCoach.activityDescriptor) return QCoach.activityDescriptor;
    if (typeof require === 'function') return require('./activity-descriptor.js');
    return null;
  }

  function getRenderersModule() {
    if (QCoach.stageRenderers) return QCoach.stageRenderers;
    if (typeof require === 'function') return require('./instrument-renderers.js');
    return null;
  }

  function getDashboardModule() {
    if (QCoach.dashboard) return QCoach.dashboard;
    if (typeof require === 'function') {
      try { return require('../core/dashboard.js'); } catch (e) {}
    }
    return null;
  }

  function getInstrumentRegistry() {
    if (QCoach.instruments) return QCoach.instruments;
    if (typeof require === 'function') {
      try { return require('../instruments/index.js').registry; } catch (e) {}
    }
    return null;
  }

  function indexSyllabusDrills(syllabus) {
    const dash = getDashboardModule();
    if (dash && typeof dash.indexSyllabusDrills === 'function') {
      return dash.indexSyllabusDrills(syllabus);
    }
    const byId = new Map();
    if (!syllabus || !syllabus.drillLibrary || typeof syllabus.drillLibrary !== 'object') return byId;
    Object.keys(syllabus.drillLibrary).forEach((paneKey) => {
      const list = syllabus.drillLibrary[paneKey];
      if (!Array.isArray(list)) return;
      list.forEach((drill) => {
        if (drill && drill.id) byId.set(drill.id, Object.assign({ paneKey }, drill));
      });
    });
    return byId;
  }

  function orderedGuidedDrills(syllabus) {
    const dash = getDashboardModule();
    if (dash && typeof dash.orderedGuidedDrills === 'function') {
      return dash.orderedGuidedDrills(syllabus);
    }
    const result = [];
    const byId = indexSyllabusDrills(syllabus);
    if (!syllabus || !Array.isArray(syllabus.guidedUnits)) return result;
    const sortedUnits = [...syllabus.guidedUnits].sort((a, b) => (a.unit || 0) - (b.unit || 0));
    sortedUnits.forEach((u) => {
      if (!Array.isArray(u.lessonIds)) return;
      u.lessonIds.forEach((lid, idx) => {
        const drill = byId.get(lid);
        if (drill) {
          result.push({
            unitNum: u.unit,
            unitTitle: u.title || `Unit ${u.unit}`,
            unitBadge: u.badge || `Unit ${u.unit}`,
            stepIndex: idx + 1,
            stepLabel: `Unit ${u.unit} · Lesson ${u.unit}.${idx + 1}`,
            drill
          });
        }
      });
    });
    return result;
  }

  function inferActivityTypeFromDrill(drill, explicitType) {
    if (explicitType) return explicitType;
    if (!drill || typeof drill !== 'object') return null;
    if (drill.isSkillGym || drill.isDailyChallenge || drill.isWeakSpotAutoDrill) return 'skill-gym';
    if (drill.isJumpExam || drill.isPlacement || String(drill.id || '').startsWith('mile-')) return 'assessment';
    return 'guided-lesson';
  }

  /**
   * Resolves and validates a launch request or existing descriptor against
   * authoritative sources (syllabus, songs, instrument registry) and the
   * 6×4 Stage renderer map.
   */
  function resolveActivity(request, sources) {
    const dm = getDescriptorModule();
    const rm = getRenderersModule();
    const src = sources || {};

    if (!dm || !rm) {
      return {
        ok: false,
        code: 'STAGE_MODULES_UNAVAILABLE',
        errors: ['Stage descriptor or renderer module is not loaded'],
        descriptor: null,
        renderer: null,
        resolvedEntity: null
      };
    }

    if (!request || typeof request !== 'object') {
      return {
        ok: false,
        code: 'MALFORMED_REQUEST',
        errors: ['Activity launch request must be a non-null object'],
        descriptor: null,
        renderer: null,
        resolvedEntity: null
      };
    }

    const activeInstrumentId = src.activeInstrumentId || null;
    const requestedInstrument = request.instrumentId || activeInstrumentId;
    const activityType = request.activityType || inferActivityTypeFromDrill(request.drill, null);
    const sourceRef = request.sourceRef ||
      (request.drill && request.drill.id) ||
      (request.song && request.song.id) ||
      (request.launchContext && (request.launchContext.drillId || request.launchContext.songId)) ||
      '';

    // Validate instrument match if caller provided explicit sourceInstrumentId or activeInstrumentId
    const validateOpts = {};
    if (request.sourceInstrumentId) validateOpts.sourceInstrumentId = request.sourceInstrumentId;
    if (src.strictActiveInstrument && activeInstrumentId) {
      validateOpts.expectedInstrumentId = activeInstrumentId;
    }

    // Authoritative source lookup (never silently substitute another instrument or activity)
    let resolvedEntity = null;
    let sourceKind = request.sourceKind || null;
    let derivedLaunchContext = Object.assign({}, request.launchContext || {});
    let derivedSequenceContext = Object.assign({}, request.sequenceContext || {});

    const syllabus = src.syllabus || null;
    const songs = Array.isArray(src.songs) ? src.songs : null;

    if (syllabus && syllabus.instrument && requestedInstrument && syllabus.instrument !== requestedInstrument) {
      return {
        ok: false,
        code: 'SOURCE_INSTRUMENT_MISMATCH',
        errors: [`Syllabus belongs to "${syllabus.instrument}" but activity targets "${requestedInstrument}"`],
        descriptor: null,
        renderer: null,
        resolvedEntity: null
      };
    }

    if (activityType === 'guided-lesson') {
      const byId = indexSyllabusDrills(syllabus);
      const ordered = orderedGuidedDrills(syllabus);
      const ordIdx = ordered.findIndex((entry) => entry.drill && entry.drill.id === sourceRef);
      const foundDrill = (ordIdx >= 0 ? ordered[ordIdx].drill : null) || byId.get(sourceRef) || null;

      if (syllabus && !foundDrill && sourceRef !== 'unit0-open-pulse') {
        return {
          ok: false,
          code: 'UNKNOWN_GUIDED_LESSON',
          errors: [`Guided lesson "${sourceRef}" was not found in the authoritative syllabus for "${requestedInstrument}"`],
          descriptor: null,
          renderer: null,
          resolvedEntity: null
        };
      }

      resolvedEntity = foundDrill || request.drill || null;
      sourceKind = 'syllabus_lesson';
      if (ordIdx >= 0) {
        derivedLaunchContext.unitNum = ordered[ordIdx].unitNum;
        derivedLaunchContext.lessonIndex = ordered[ordIdx].stepIndex;
        if (!derivedSequenceContext.source) derivedSequenceContext.source = 'guided_path';
        derivedSequenceContext.currentIndex = ordIdx;
      }
      if (resolvedEntity) {
        derivedLaunchContext.drillId = resolvedEntity.id || sourceRef;
        derivedLaunchContext.title = derivedLaunchContext.title || resolvedEntity.title || sourceRef;
        const contracts = getAssessmentContracts();
        if (contracts && typeof contracts.resolveAssessmentTaskRoute === 'function') {
          const route = contracts.resolveAssessmentTaskRoute(requestedInstrument, resolvedEntity);
          if (!route || !route.valid || route.route === 'reject') {
            const isSrErr = route && (route.reason === 'malformed_or_unsupported_sight_reading_mode' || route.reason === 'sight_reading_task_mode_mismatch');
            return {
              ok: false,
              code: isSrErr ? 'INVALID_SIGHT_READING_MODE' : 'INVALID_ASSESSMENT_ROUTE',
              errors: [`Guided lesson "${sourceRef}" failed assessment route validation (${route ? route.reason : 'unknown'})`],
              descriptor: null,
              renderer: null,
              resolvedEntity: null
            };
          }
          derivedLaunchContext.resolvedRoute = route;
          if (route.route === 'sight_reading_staff' || route.route === 'sight_reading_symbols') {
            derivedLaunchContext.sightReadingMode = route.sightReadingMode;
            derivedLaunchContext.playMode = 'sight_reading';
          } else if (resolvedEntity.playMode === 'scale') {
            derivedLaunchContext.playMode = 'scale';
          } else {
            derivedLaunchContext.playMode = derivedLaunchContext.playMode || 'chord';
          }
        } else if (resolvedEntity.playMode === 'scale') {
          derivedLaunchContext.playMode = 'scale';
        } else {
          derivedLaunchContext.playMode = derivedLaunchContext.playMode || 'chord';
        }
      }
    } else if (activityType === 'skill-gym') {
      const byId = indexSyllabusDrills(syllabus);
      const foundDrill = byId.get(sourceRef) || null;
      const isSyntheticGym = Boolean(
        request.drill &&
        (request.drill.isDailyChallenge || request.drill.isWeakSpotAutoDrill || request.drill.isSkillGym)
      );

      if (syllabus && !foundDrill && !isSyntheticGym) {
        return {
          ok: false,
          code: 'UNKNOWN_SKILL_GYM_DRILL',
          errors: [`Skill Gym drill "${sourceRef}" was not found in the authoritative drill library for "${requestedInstrument}"`],
          descriptor: null,
          renderer: null,
          resolvedEntity: null
        };
      }

      resolvedEntity = foundDrill
        ? Object.assign({}, foundDrill, request.drill || {}, { isSkillGym: true })
        : (request.drill ? Object.assign({}, request.drill, { isSkillGym: true }) : null);
      sourceKind = 'drill_library';
      derivedLaunchContext.drillId = sourceRef;
      if (resolvedEntity) {
        derivedLaunchContext.title = derivedLaunchContext.title || resolvedEntity.title || sourceRef;
        const contracts = getAssessmentContracts();
        if (contracts && typeof contracts.resolveAssessmentTaskRoute === 'function') {
          const route = contracts.resolveAssessmentTaskRoute(requestedInstrument, resolvedEntity);
          if (!route || !route.valid || route.route === 'reject') {
            const isSrErr = route && (route.reason === 'malformed_or_unsupported_sight_reading_mode' || route.reason === 'sight_reading_task_mode_mismatch');
            return {
              ok: false,
              code: isSrErr ? 'INVALID_SIGHT_READING_MODE' : 'INVALID_ASSESSMENT_ROUTE',
              errors: [`Skill Gym drill "${sourceRef}" failed assessment route validation (${route ? route.reason : 'unknown'})`],
              descriptor: null,
              renderer: null,
              resolvedEntity: null
            };
          }
          derivedLaunchContext.resolvedRoute = route;
          if (route.route === 'sight_reading_staff' || route.route === 'sight_reading_symbols') {
            derivedLaunchContext.sightReadingMode = route.sightReadingMode;
            derivedLaunchContext.playMode = 'sight_reading';
          } else {
            derivedLaunchContext.playMode = resolvedEntity.playMode === 'scale' ? 'scale' : 'chord';
          }
        } else {
          derivedLaunchContext.playMode = resolvedEntity.playMode === 'scale' ? 'scale' : 'chord';
        }
      }
      if (!derivedSequenceContext.source) derivedSequenceContext.source = 'skill_gym';
    } else if (activityType === 'song-practice') {
      const foundSong = songs ? songs.find((s) => s && s.id === sourceRef) : (request.song || null);
      if (songs && !foundSong) {
        return {
          ok: false,
          code: 'UNKNOWN_SONG',
          errors: [`Song "${sourceRef}" was not found in the Songbook library`],
          descriptor: null,
          renderer: null,
          resolvedEntity: null
        };
      }
      resolvedEntity = foundSong || request.song || null;
      sourceKind = 'songbook_song';
      derivedLaunchContext.songId = sourceRef;
      if (resolvedEntity) {
        derivedLaunchContext.title = derivedLaunchContext.title || resolvedEntity.title || sourceRef;
      }
      if (!derivedSequenceContext.source) derivedSequenceContext.source = 'songbook';
    } else if (activityType === 'assessment') {
      const isPlacement = sourceRef === 'placement-check' ||
        sourceRef.startsWith('placement:') ||
        (derivedLaunchContext.assessmentKind === 'placement');
      const byId = indexSyllabusDrills(syllabus);
      const foundDrill = byId.get(sourceRef) || null;

      if (isPlacement) {
        const reg = getInstrumentRegistry();
        const mod = reg && typeof reg.get === 'function' ? reg.get(requestedInstrument) : null;
        sourceKind = 'assessment_placement';
        derivedLaunchContext.assessmentKind = 'placement';
        derivedLaunchContext.title = derivedLaunchContext.title || `${(mod && mod.shortLabel) || requestedInstrument} Placement Check`;
        resolvedEntity = {
          id: sourceRef,
          assessmentKind: 'placement',
          instrumentId: requestedInstrument,
          stages: (mod && mod.placementStages) || []
        };
      } else {
        if (syllabus && !foundDrill && !request.drill) {
          return {
            ok: false,
            code: 'UNKNOWN_ASSESSMENT',
            errors: [`Assessment "${sourceRef}" was not found in the authoritative syllabus for "${requestedInstrument}"`],
            descriptor: null,
            renderer: null,
            resolvedEntity: null
          };
        }
        resolvedEntity = foundDrill || request.drill || null;
        const isJump = Boolean(
          (resolvedEntity && resolvedEntity.isJumpExam) ||
          derivedLaunchContext.assessmentKind === 'jump_exam'
        );
        sourceKind = isJump ? 'assessment_jump_exam' : 'assessment_milestone';
        derivedLaunchContext.assessmentKind = isJump ? 'jump_exam' : 'milestone';
        derivedLaunchContext.drillId = sourceRef;
        if (resolvedEntity) {
          derivedLaunchContext.title = derivedLaunchContext.title || resolvedEntity.title || sourceRef;
        }
      }
      derivedLaunchContext.playMode = 'assessment';
      if (!derivedSequenceContext.source) derivedSequenceContext.source = 'assessment';
    }

    const built = dm.createActivityDescriptor({
      activityId: request.activityId,
      activityType,
      instrumentId: requestedInstrument,
      sourceRef,
      sourceKind,
      rendererKey: request.rendererKey,
      launchContext: derivedLaunchContext,
      sequenceContext: derivedSequenceContext,
      resumeRef: request.resumeRef
    }, validateOpts);

    if (!built.ok) {
      return {
        ok: false,
        code: built.code,
        errors: built.errors,
        descriptor: null,
        renderer: null,
        resolvedEntity: null
      };
    }

    const rendererRes = rm.resolveRenderer(built.descriptor);
    if (!rendererRes.ok) {
      return {
        ok: false,
        code: rendererRes.code,
        errors: [rendererRes.reason],
        descriptor: built.descriptor,
        renderer: null,
        fallback: rendererRes.fallback,
        resolvedEntity: null
      };
    }

    return {
      ok: true,
      code: null,
      errors: [],
      descriptor: built.descriptor,
      renderer: rendererRes.renderer,
      resolvedEntity,
      resolvedRoute: derivedLaunchContext.resolvedRoute || null
    };
  }

  /**
   * Resolves the exact next valid activity from the authoritative existing sequence
   * without inventing order, bypassing prerequisites, or marking the current activity complete.
   */
  function resolveNextActivity(currentDescriptor, sources) {
    const dm = getDescriptorModule();
    const src = sources || {};

    const validCur = dm ? dm.validateActivityDescriptor(currentDescriptor) : { ok: false, errors: ['Missing descriptor module'] };
    if (!validCur.ok) {
      return {
        ok: false,
        hasNext: false,
        reason: 'invalid_current_descriptor',
        errors: validCur.errors,
        nextDescriptor: null,
        returnTo: 'learn'
      };
    }

    const inst = currentDescriptor.instrumentId;
    const seq = currentDescriptor.sequenceContext || {};

    // 1. Authoritative M4 Daily Plan sequence (strict planId + instrument + blockKey binding; never cross-links plans)
    if (seq.source === 'daily_plan') {
      const plan = src.dailyPlan;
      if (!plan || !Array.isArray(plan.blocks) || plan.blocks.length === 0) {
        return {
          ok: true,
          hasNext: false,
          reason: 'plan_unavailable_or_stale',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }
      const expectedPlanId = seq.planId || (currentDescriptor.launchContext && currentDescriptor.launchContext.planId) || null;
      const actualPlanId = plan.planId || (plan.instrumentId && plan.dateKey ? `${plan.instrumentId}:${plan.dateKey}` : null);
      if (plan.instrumentId && plan.instrumentId !== inst) {
        return {
          ok: true,
          hasNext: false,
          reason: 'plan_unavailable_or_stale',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }
      if (expectedPlanId && actualPlanId && expectedPlanId !== actualPlanId) {
        return {
          ok: true,
          hasNext: false,
          reason: 'plan_unavailable_or_stale',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }

      const blocks = plan.blocks;
      const curBlockKey = seq.planBlockKey || (currentDescriptor.launchContext && currentDescriptor.launchContext.planBlockKey) || null;
      const curIdx = curBlockKey ? blocks.findIndex((b) => b && b.blockKey === curBlockKey) : -1;
      if (curIdx < 0) {
        return {
          ok: true,
          hasNext: false,
          reason: 'plan_unavailable_or_stale',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }

      const doneMap = src.dailyPlanDoneMap || {};
      let skippedLocked = false;
      for (let i = curIdx + 1; i < blocks.length; i += 1) {
        const blk = blocks[i];
        if (!blk || !blk.blockKey || doneMap[blk.blockKey]) continue;

        // Respect prerequisite / unlock rules for drill-based plan blocks
        if (blk.drill && blk.drill.id && typeof src.isLessonUnlocked === 'function' && !blk.drill.isSkillGym) {
          if (!src.isLessonUnlocked(blk.drill.id, blk)) {
            skippedLocked = true;
            continue;
          }
        }

        const req = blk.activityType === 'song' && blk.songId
          ? {
            activityType: 'song-practice',
            instrumentId: inst,
            sourceRef: blk.songId,
            launchContext: {
              songId: blk.songId,
              planId: actualPlanId || expectedPlanId,
              planBlockKey: blk.blockKey,
              expectedCompletionTargetId: blk.completionTargetId || (`song:${blk.songId}`),
              title: blk.title || ''
            },
            sequenceContext: {
              source: 'daily_plan',
              planId: actualPlanId || expectedPlanId,
              planBlockKey: blk.blockKey,
              currentIndex: i
            }
          }
          : (blk.drill ? {
            activityType: inferActivityTypeFromDrill(blk.drill, null),
            instrumentId: inst,
            sourceRef: blk.drill.id,
            drill: blk.drill,
            launchContext: {
              drillId: blk.drill.id,
              planId: actualPlanId || expectedPlanId,
              planBlockKey: blk.blockKey,
              expectedCompletionTargetId: blk.completionTargetId || blk.drill.id,
              title: blk.title || blk.drill.title || ''
            },
            sequenceContext: {
              source: 'daily_plan',
              planId: actualPlanId || expectedPlanId,
              planBlockKey: blk.blockKey,
              currentIndex: i
            }
          } : null);

        if (!req) continue;
        const resolved = resolveActivity(req, src);
        if (resolved.ok) {
          return {
            ok: true,
            hasNext: true,
            reason: 'next_daily_plan_block',
            nextDescriptor: resolved.descriptor,
            resolvedEntity: resolved.resolvedEntity,
            renderer: resolved.renderer,
            returnTo: null
          };
        }
      }

      return {
        ok: true,
        hasNext: false,
        reason: skippedLocked ? 'prerequisite_locked' : 'end_of_sequence',
        nextDescriptor: null,
        returnTo: 'learn'
      };
    }

    // 2. Authoritative Guided Path curriculum sequence
    if (currentDescriptor.activityType === 'guided-lesson' || seq.source === 'guided_path') {
      const ordered = orderedGuidedDrills(src.syllabus);
      if (ordered.length === 0) {
        return {
          ok: true,
          hasNext: false,
          reason: 'end_of_sequence',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }
      const idx = ordered.findIndex((e) => e.drill && e.drill.id === currentDescriptor.sourceRef);
      if (idx < 0 || idx + 1 >= ordered.length) {
        return {
          ok: true,
          hasNext: false,
          reason: 'end_of_sequence',
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }

      const nextEntry = ordered[idx + 1];
      const nextDrill = nextEntry.drill;

      // Respect existing prerequisite / unlock rules — never bypass
      if (typeof src.isLessonUnlocked === 'function' && !src.isLessonUnlocked(nextDrill.id, nextEntry)) {
        return {
          ok: true,
          hasNext: false,
          reason: 'prerequisite_locked',
          lockedSourceRef: nextDrill.id,
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }

      const nextType = String(nextDrill.id || '').startsWith('mile-') ? 'assessment' : 'guided-lesson';
      const resolved = resolveActivity({
        activityType: nextType,
        instrumentId: inst,
        sourceRef: nextDrill.id,
        drill: nextDrill,
        launchContext: {
          unitNum: nextEntry.unitNum,
          lessonIndex: nextEntry.stepIndex,
          drillId: nextDrill.id,
          assessmentKind: nextType === 'assessment' ? 'milestone' : null,
          title: nextDrill.title || nextDrill.id
        },
        sequenceContext: {
          source: 'guided_path',
          currentIndex: idx + 1
        }
      }, src);

      if (!resolved.ok) {
        return {
          ok: true,
          hasNext: false,
          reason: 'invalid_next',
          errors: resolved.errors,
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }

      return {
        ok: true,
        hasNext: true,
        reason: 'next_guided_lesson',
        nextDescriptor: resolved.descriptor,
        resolvedEntity: resolved.resolvedEntity,
        renderer: resolved.renderer,
        returnTo: null
      };
    }

    // 3. Explicit Song Setlist sequence (never loops or picks an arbitrary song)
    if (currentDescriptor.activityType === 'song-practice' && Array.isArray(seq.setlistSongIds) && seq.setlistSongIds.length > 0) {
      const curSongIdx = seq.setlistSongIds.indexOf(currentDescriptor.sourceRef);
      if (curSongIdx >= 0 && curSongIdx + 1 < seq.setlistSongIds.length) {
        const nextSongId = seq.setlistSongIds[curSongIdx + 1];
        const resolved = resolveActivity({
          activityType: 'song-practice',
          instrumentId: inst,
          sourceRef: nextSongId,
          sequenceContext: {
            source: 'songbook',
            currentIndex: curSongIdx + 1,
            setlistSongIds: seq.setlistSongIds
          }
        }, src);
        if (resolved.ok) {
          return {
            ok: true,
            hasNext: true,
            reason: 'next_setlist_song',
            nextDescriptor: resolved.descriptor,
            resolvedEntity: resolved.resolvedEntity,
            renderer: resolved.renderer,
            returnTo: null
          };
        }
        return {
          ok: true,
          hasNext: false,
          reason: 'invalid_next',
          errors: resolved.errors,
          nextDescriptor: null,
          returnTo: 'learn'
        };
      }
    }

    // 4. Default: no authoritative next item — clear end-of-sequence back to Learn
    return {
      ok: true,
      hasNext: false,
      reason: 'end_of_sequence',
      nextDescriptor: null,
      returnTo: 'learn'
    };
  }

  /**
   * Produces the truthful 6 instruments × 4 activity families coverage matrix.
   */
  function getCoverageMatrix(syllabiByInstrument) {
    const dm = getDescriptorModule();
    const rm = getRenderersModule();
    if (!dm || !rm) return [];
    const syllabi = syllabiByInstrument || {};
    const rows = [];

    dm.CANONICAL_INSTRUMENTS.forEach((instrumentId) => {
      const syl = syllabi[instrumentId] || null;
      const profile = rm.getInstrumentProfile(instrumentId);
      dm.ACTIVITY_TYPES.forEach((activityType) => {
        const hasRend = rm.hasRenderer(instrumentId, activityType);
        rows.push({
          instrumentId,
          activityType,
          rendererKey: `${instrumentId}:${activityType}`,
          supported: hasRend,
          surfaceType: profile ? profile.surfaceType : null,
          notationModel: profile ? profile.notationModel : null,
          guidedUnitsCount: syl && Array.isArray(syl.guidedUnits) ? syl.guidedUnits.length : null
        });
      });
    });

    return rows;
  }

  const activityRegistryModule = Object.freeze({
    resolveActivity,
    resolveNextActivity,
    getCoverageMatrix,
    indexSyllabusDrills,
    orderedGuidedDrills
  });

  QCoach.activityRegistry = activityRegistryModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = activityRegistryModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
