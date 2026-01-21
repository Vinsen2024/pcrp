import React, { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BookInfoCard } from './review/BookInfoCard'
import { CoverPreviewModal } from './review/CoverPreviewModal'
import { HumanReviewPanel } from './review/HumanReviewPanel'
import { MachineReviewCard } from './review/MachineReviewCard'
import { MachineReviewPanel } from './review/MachineReviewPanel'
import { PlatformMachineReviewPanel } from './review/PlatformMachineReviewPanel'
import { PlatformEnhancementCard } from './review/PlatformEnhancementCard'
import { ReviewHistoryPanel } from './review/ReviewHistoryPanel'
import { useReviewPage } from './review/useReviewPage'
import { useEntitlements } from '../../hooks/useEntitlements'
import { FeatureGate } from '../FeatureGate'

export function ReviewPage() {
  const { taskId } = useParams()
  const entitlements = useEntitlements()
  const review = useReviewPage(taskId, {
    entitlements: entitlements.entitlements,
    reloadEntitlements: entitlements.reload,
  })
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null)
  const humanPanelRef = useRef<HTMLDivElement | null>(null)
  const coverUrl = review.task?.book?.coverUrl
  const openPreview = (url: string, title: string) => setPreviewImage({ url, title })
  const closePreview = () => setPreviewImage(null)
  const focusHumanPanel = () => {
    if (!humanPanelRef.current) return
    humanPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const focusable = humanPanelRef.current.querySelector('select, textarea, input')
    if (focusable instanceof HTMLElement) {
      focusable.focus()
    }
  }
  const coverNode = coverUrl ? (
    <img
      className="thumb"
      src={coverUrl}
      alt="封面"
      style={{ cursor: 'zoom-in' }}
      onClick={() => openPreview(coverUrl, '封面预览')}
    />
  ) : (
    <div
      className="thumb"
      style={{
        width: 96,
        height: 96,
        border: '1px dashed #ddd',
        borderRadius: 10,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#888',
      }}
    >
      无封面
    </div>
  )

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">审读任务 - {review.task?.id ?? '-'}</div>
        </div>
        <div className="row">
          <button onClick={review.onBack}>返回</button>
        </div>
      </div>

      {review.err && (
        <div className="card" style={{ borderColor: '#f5c2c7', background: '#fff5f5' }}>
          {review.err}
        </div>
      )}

      <div className="reviewGrid">
        <div className="reviewColumn">
          <BookInfoCard task={review.task} coverNode={coverNode} />
          <FeatureGate
            feature="PLATFORM_MASTER_DATA"
            entitlements={entitlements.entitlements}
            loading={entitlements.loading}
          >
            <PlatformEnhancementCard
              platformEnabled={review.platformEnabled}
              platformToggleLabel={review.platformToggleLabel}
              platformLoading={review.platformLoading}
              platformErr={review.platformErr}
              platformInfo={review.platformInfo}
              platformUpdatedAt={review.platformUpdatedAt}
              platformCover={review.platformCover}
              platformFields={review.platformFields}
              platformImageIndex={review.platformImageIndex}
              platformImageList={review.platformImageList}
              onToggle={review.togglePlatformEnhancement}
              onChangeImageIndex={review.setPlatformImageIndex}
            />
          </FeatureGate>
          <FeatureGate
            feature="MACHINE_REVIEW"
            entitlements={entitlements.entitlements}
            loading={entitlements.loading}
          >
            <MachineReviewPanel
              task={review.task}
              machineJobs={review.machineJobs}
              machineRunning={review.machineRunning}
              canRunMachineReview={review.canRunMachineReview}
              machineRunErr={review.machineRunErr}
              onRunMachineReview={review.runMachineReview}
              onReuseMachineReview={() => {
                review.reuseMachineReview()
                focusHumanPanel()
              }}
              patternSnapshot={review.patternSnapshot}
              patternSnapshotErr={review.patternSnapshotErr}
              patternSnapshotStatus={review.patternSnapshotStatus}
              signals={review.signals}
              signalsLoading={review.signalsLoading}
              signalsErr={review.signalsErr}
              findings={review.machineFindings}
              findingsLoading={review.machineFindingsLoading}
              findingsErr={review.machineFindingsErr}
              segmentText={review.machineReviewText}
            />
            <MachineReviewCard
              task={review.task}
              machineRisk={review.machineRisk}
              machineCategories={review.machineCategories}
              machineCategoryFilter={review.machineCategoryFilter}
              onMachineCategoryFilterChange={review.setMachineCategoryFilter}
              machineFindings={review.machineFindings}
              machineFindingsErr={review.machineFindingsErr}
              visibleFindings={review.visibleFindings}
              hasMachineReview={review.hasMachineReview}
              machineConfig={review.machineConfig}
              remainingQuota={review.remainingQuota}
              machineRunErr={review.machineRunErr}
              canRunMachineReview={review.canRunMachineReview}
              machineRunning={review.machineRunning}
              runMachineReview={review.runMachineReview}
              signalsErr={review.signalsErr}
              aiErr={review.aiErr}
              aiSummary={review.aiSummary}
              aiSignals={review.aiSignals}
              sensitiveEntitySignals={review.sensitiveEntitySignals}
              sensitiveTopicSignals={review.sensitiveTopicSignals}
              sensitiveImageSignals={review.sensitiveImageSignals}
              machineReviewAt={review.machineReviewAt}
              onPreviewImage={(url) => openPreview(url, '敏感图片预览')}
              aiEntitlement={review.aiEntitlement}
            />
          </FeatureGate>
          <PlatformMachineReviewPanel
            entitlement={review.platformMachineEntitlement}
            entitlementLoading={entitlements.loading}
            running={review.platformMachineRunning}
            canRun={review.canRunPlatformMachineReview}
            runErr={review.platformMachineRunErr}
            onRun={review.runPlatformMachineReview}
            onReuse={() => {
              review.reusePlatformMachineReview()
              focusHumanPanel()
            }}
            signals={review.platformSignals}
            signalsErr={review.platformSignalsErr}
            findings={review.platformFindings}
            findingsErr={review.platformFindingsErr}
            findingsLoading={review.machineFindingsLoading}
            signalsLoading={review.signalsLoading}
            segmentText={review.machineReviewText}
            triggeredBy={review.platformMachineJobs[0]?.triggeredBy || null}
            runAt={review.platformMachineReviewAt}
            ruleVersion={review.platformMachineJobs[0]?.ruleVersion || null}
          />
          <ReviewHistoryPanel history={review.history} historyErr={review.historyErr} />
        </div>

        <div className="reviewColumn">
          <div className="reviewSticky">
            <div ref={humanPanelRef}>
              <HumanReviewPanel
              dicts={review.dicts}
              decision={review.decision}
              onDecisionChange={review.setDecision}
              sensitiveReason={review.sensitiveReason}
              onSensitiveReasonChange={review.setSensitiveReason}
              humanResult={review.humanResult}
              onHumanResultChange={review.setHumanResult}
              handleEnabled={review.handleEnabled}
              useRedact={review.useRedact}
              onUseRedactChange={review.setUseRedact}
              useTear={review.useTear}
              onUseTearChange={review.setUseTear}
              useStamp={review.useStamp}
              onUseStampChange={review.setUseStamp}
              redactRows={review.redactRows}
              onRedactRowsChange={review.setRedactRows}
              tearPagesText={review.tearPagesText}
              onTearPagesTextChange={review.setTearPagesText}
              remark={review.remark}
              onRemarkChange={review.setRemark}
              manualSensitiveTerms={review.manualSensitiveTerms}
              onManualSensitiveTermsChange={review.setManualSensitiveTerms}
              manualSensitiveEntities={review.manualSensitiveEntities}
              onManualSensitiveEntitiesChange={review.setManualSensitiveEntities}
              manualSensitiveTopics={review.manualSensitiveTopics}
              onManualSensitiveTopicsChange={review.setManualSensitiveTopics}
              entityOptions={review.entityOptions}
              uploadSession={review.uploadSession}
              attachments={review.attachments}
              onUploadLocal={review.uploadLocal}
              onDeleteAttachment={review.deleteAttachment}
              uploading={review.uploading}
              uploadErr={review.uploadErr}
              onCreateUploadSession={review.reloadUploadSession}
              saving={review.saving}
              onSubmit={review.submit}
              hasMachineReview={review.hasMachineReview}
              onReuseMachineReview={review.reuseMachineReview}
              onPreviewImage={openPreview}
              />
            </div>
          </div>
        </div>
      </div>

      <CoverPreviewModal
        isOpen={Boolean(previewImage)}
        coverUrl={previewImage?.url || ''}
        title={previewImage?.title}
        onClose={closePreview}
      />
    </div>
  )
}
